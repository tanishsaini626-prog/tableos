import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface VerifyOrderPaymentRequest {
  restaurantId: string;
  orderId: string;
  tableId?: string;
  provider: "razorpay" | "stripe" | "demo";
  tipAmount: number;
  totalAmount: number;
  paymentMethod: string;
  razorpay_order_id?: string;
  razorpay_payment_id?: string;
  razorpay_signature?: string;
  stripe_session_id?: string;
}

function verifyRazorpayPaymentSignature(
  razorpayOrderId: string,
  razorpayPaymentId: string,
  signature: string,
  secret: string
): boolean {
  const expected = crypto
    .createHmac("sha256", secret)
    .update(`${razorpayOrderId}|${razorpayPaymentId}`)
    .digest("hex");

  const sigBuf = Buffer.from(signature, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

async function persistPaidOrderInSupabase(input: VerifyOrderPaymentRequest): Promise<boolean> {
  const admin = getSupabaseAdminClient();
  if (!admin) return false;

  // Idempotency check: verify order exists for this restaurant and compute authoritative total
  const [restRes, orderRes] = await Promise.all([
    admin.from("restaurants").select("tax_rate").eq("id", input.restaurantId).maybeSingle(),
    admin
      .from("orders")
      .select("id, status, subtotal, tax_amount")
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.orderId)
      .maybeSingle(),
  ]);

  if (orderRes.error) throw orderRes.error;
  if (!orderRes.data) {
    throw new Error("Order not found for this restaurant.");
  }

  if (orderRes.data.status !== "paid") {
    const subtotal = Number(orderRes.data.subtotal);
    const taxAmount =
      Number(orderRes.data.tax_amount) ||
      Number((subtotal * (Number(restRes.data?.tax_rate) || 0)).toFixed(2));
    const safeTip = Number(Math.max(0, Number(input.tipAmount) || 0).toFixed(2));
    const authoritativeTotal = Number((subtotal + taxAmount + safeTip).toFixed(2));

    const { error: orderErr } = await admin
      .from("orders")
      .update({
        status: "paid",
        payment_method: input.paymentMethod,
        tip_amount: safeTip,
        total_amount: authoritativeTotal,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.orderId);

    if (orderErr) throw orderErr;
  }

  if (input.tableId) {
    await admin
      .from("floor_tables")
      .update({
        status: "available",
        needs_waiter: false,
        waiter_called_at: null,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.tableId);
  }

  return true;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Partial<VerifyOrderPaymentRequest>;
    const {
      restaurantId,
      orderId,
      provider = "demo",
      tipAmount = 0,
      totalAmount = 0,
      paymentMethod = "Card",
    } = body;

    if (!restaurantId || !orderId) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, orderId." },
        { status: 400 }
      );
    }

    // 1. Verify Razorpay HMAC-SHA256 signature when live secret is present
    if (provider === "razorpay") {
      const rzpSecret = process.env.RAZORPAY_KEY_SECRET?.trim();
      if (rzpSecret) {
        if (
          !body.razorpay_order_id ||
          !body.razorpay_payment_id ||
          !body.razorpay_signature
        ) {
          return NextResponse.json(
            { error: "Missing Razorpay payment verification parameters." },
            { status: 400 }
          );
        }
        const ok = verifyRazorpayPaymentSignature(
          body.razorpay_order_id,
          body.razorpay_payment_id,
          body.razorpay_signature,
          rzpSecret
        );
        if (!ok) {
          return NextResponse.json(
            { error: "Invalid Razorpay payment signature." },
            { status: 401 }
          );
        }
      }
    }

    // 2. Verify Stripe Checkout Session status when live secret is present
    if (provider === "stripe") {
      const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();
      if (stripeKey) {
        if (!body.stripe_session_id) {
          return NextResponse.json(
            { error: "Missing stripe_session_id." },
            { status: 400 }
          );
        }
        const stripeRes = await fetch(
          `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(
            body.stripe_session_id
          )}`,
          {
            headers: { Authorization: `Bearer ${stripeKey}` },
          }
        );
        const session = (await stripeRes.json()) as {
          payment_status?: string;
          error?: { message?: string };
        };
        if (!stripeRes.ok || session.payment_status !== "paid") {
          return NextResponse.json(
            { error: session.error?.message ?? "Stripe payment is not marked as paid." },
            { status: 402 }
          );
        }
      }
    }

    const persisted = await persistPaidOrderInSupabase({
      restaurantId,
      orderId,
      tableId: body.tableId,
      provider,
      tipAmount,
      totalAmount,
      paymentMethod,
    });

    return NextResponse.json({
      verified: true,
      mode: provider === "demo" ? "demo" : "live",
      persisted,
      orderId,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment verification failed." },
      { status: 500 }
    );
  }
}
