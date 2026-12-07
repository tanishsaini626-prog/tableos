import crypto from "crypto";
import { NextResponse } from "next/server";
import { resolveGuestRazorpayCredentials } from "@/lib/payment-config";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";
import type { Order } from "@/lib/types";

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

const NOT_CONFIGURED_PAYLOAD = {
  code: "RESTAURANT_PAYMENTS_NOT_CONFIGURED",
  error:
    "Online payments are not enabled for this restaurant yet. Please choose Cash at Table.",
} as const;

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

async function persistPaidOrderInSupabase(
  input: VerifyOrderPaymentRequest
): Promise<{ persisted: boolean; order: Order | null }> {
  const admin = getSupabaseAdminClient();
  if (!admin) return { persisted: false, order: null };

  // Idempotency check: verify order exists for this restaurant and compute authoritative total
  const [restRes, orderRes] = await Promise.all([
    admin.from("restaurants").select("tax_rate").eq("id", input.restaurantId).maybeSingle(),
    admin
      .from("orders")
      .select("*")
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.orderId)
      .maybeSingle(),
  ]);

  if (orderRes.error) throw orderRes.error;
  if (!orderRes.data) {
    throw new Error("Order not found for this restaurant.");
  }

  let finalOrder = orderRes.data as Order;

  // Idempotent update: if already paid, return existing order with HTTP 200
  if (finalOrder.status !== "paid") {
    const subtotal = Number(finalOrder.subtotal);
    const taxAmount =
      Number(finalOrder.tax_amount) ||
      Number((subtotal * (Number(restRes.data?.tax_rate) || 0)).toFixed(2));
    const safeTip = Number(Math.max(0, Number(input.tipAmount) || 0).toFixed(2));
    const authoritativeTotal = Number((subtotal + taxAmount + safeTip).toFixed(2));

    const { data: updatedOrder, error: orderErr } = await admin
      .from("orders")
      .update({
        status: "paid",
        payment_method: input.paymentMethod,
        tip_amount: safeTip,
        total_amount: authoritativeTotal,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("id", input.orderId)
      .select("*")
      .single();

    if (orderErr) throw orderErr;
    finalOrder = updatedOrder as Order;
  }

  const targetTableId = input.tableId || finalOrder.table_id;
  if (targetTableId) {
    await admin
      .from("floor_tables")
      .update({
        status: "available",
        needs_waiter: false,
        waiter_called_at: null,
      })
      .eq("restaurant_id", input.restaurantId)
      .eq("id", targetTableId);
  }

  return { persisted: true, order: finalOrder };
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

    const admin = getSupabaseAdminClient();

    // Never allow forged "demo" provider verification in Supabase Production Mode
    if (admin && provider === "demo") {
      return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
    }

    // 1. Verify Razorpay HMAC-SHA256 signature using the restaurant's own decrypted key secret
    if (provider === "razorpay") {
      const rzpConfig = await resolveGuestRazorpayCredentials(restaurantId);

      if (rzpConfig.status === "unconfigured") {
        return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
      }

      if (rzpConfig.status === "ready") {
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
          rzpConfig.keySecret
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
      if (admin && !stripeKey) {
        return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
      }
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

    const { persisted, order } = await persistPaidOrderInSupabase({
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
      paid: persisted,
      persisted,
      mode: provider === "demo" ? "demo" : "live",
      orderId,
      order,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Payment verification failed." },
      { status: 500 }
    );
  }
}
