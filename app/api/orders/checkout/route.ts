import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAppUrl, normalizeBaseUrl } from "@/lib/env";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface OrderCheckoutRequest {
  restaurantId: string;
  orderId: string;
  amount: number;
  tipAmount?: number;
  currency: string;
  provider: "razorpay" | "stripe" | "cash";
  splitShareLabel?: string;
  returnUrl?: string;
}

function normalizeCurrencyCode(symbolOrCode: string): string {
  const s = symbolOrCode.trim();
  if (s === "₹" || s.toUpperCase() === "INR") return "INR";
  if (s === "$" || s.toUpperCase() === "USD") return "USD";
  if (s === "€" || s.toUpperCase() === "EUR") return "EUR";
  if (s === "£" || s.toUpperCase() === "GBP") return "GBP";
  return "USD";
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "orders-checkout", 20, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as Partial<OrderCheckoutRequest>;
    const {
      restaurantId,
      orderId,
      amount: clientAmount,
      tipAmount: clientTip = 0,
      currency: clientCurrency = "₹",
      provider,
      splitShareLabel,
      returnUrl,
    } = body;

    if (!restaurantId || !orderId || !provider) {
      return NextResponse.json(
        { error: "Missing or invalid fields: restaurantId, orderId, provider." },
        { status: 400 }
      );
    }

    // Compute authoritative payable amount from Postgres when in Supabase Production Mode
    let authoritativeAmount = typeof clientAmount === "number" ? clientAmount : 0;
    let authoritativeTip = Math.max(0, Number(clientTip) || 0);
    let authoritativeCurrency = clientCurrency;

    const admin = getSupabaseAdminClient();
    if (admin) {
      const [restRes, orderRes, itemsRes] = await Promise.all([
        admin
          .from("restaurants")
          .select("currency, tax_rate")
          .eq("id", restaurantId)
          .maybeSingle(),
        admin
          .from("orders")
          .select("id, status, subtotal, tax_amount")
          .eq("restaurant_id", restaurantId)
          .eq("id", orderId)
          .maybeSingle(),
        admin
          .from("order_items")
          .select("quantity, unit_price")
          .eq("restaurant_id", restaurantId)
          .eq("order_id", orderId),
      ]);

      if (!restRes.data || !orderRes.data) {
        return NextResponse.json(
          { error: "Order not found for this restaurant." },
          { status: 404 }
        );
      }

      if (orderRes.data.status === "paid") {
        return NextResponse.json(
          { error: "This order has already been paid." },
          { status: 409 }
        );
      }

      const items = (itemsRes.data ?? []) as Array<{
        quantity: number;
        unit_price: number;
      }>;
      const computedSubtotal =
        items.length > 0
          ? items.reduce((sum, i) => sum + Number(i.unit_price) * i.quantity, 0)
          : Number(orderRes.data.subtotal);
      const taxRate = Number(restRes.data.tax_rate) || 0;
      const computedTax = Number((computedSubtotal * taxRate).toFixed(2));
      authoritativeTip = Number(
        Math.min(Math.max(0, authoritativeTip), computedSubtotal * 2).toFixed(2)
      );
      authoritativeAmount = Number(
        (computedSubtotal + computedTax + authoritativeTip).toFixed(2)
      );
      authoritativeCurrency = restRes.data.currency || clientCurrency;
    }

    if (authoritativeAmount <= 0) {
      return NextResponse.json(
        { error: "Payable amount must be greater than zero." },
        { status: 400 }
      );
    }

    if (provider === "cash") {
      return NextResponse.json({
        mode: "cash",
        orderId,
        amount: authoritativeAmount,
        tipAmount: authoritativeTip,
      });
    }

    const currencyCode = normalizeCurrencyCode(authoritativeCurrency);
    const minorUnitAmount = Math.round(authoritativeAmount * 100);
    const tipAmount = authoritativeTip;
    const amount = authoritativeAmount;

    // 1. Live Razorpay Orders API (INR / UPI / Cards)
    const rzpKeyId = process.env.RAZORPAY_KEY_ID?.trim();
    const rzpKeySecret = process.env.RAZORPAY_KEY_SECRET?.trim();

    if (provider === "razorpay" && rzpKeyId && rzpKeySecret) {
      const authHeader = Buffer.from(`${rzpKeyId}:${rzpKeySecret}`).toString("base64");
      const rzpRes = await fetch("https://api.razorpay.com/v1/orders", {
        method: "POST",
        headers: {
          Authorization: `Basic ${authHeader}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          amount: minorUnitAmount,
          currency: currencyCode,
          receipt: `ord_${orderId.slice(0, 20)}`,
          notes: {
            restaurant_id: restaurantId,
            order_id: orderId,
            tip_amount: String(tipAmount),
            split_share: splitShareLabel ?? "Full Bill",
          },
        }),
      });

      const rzpJson = (await rzpRes.json()) as {
        id?: string;
        amount?: number;
        currency?: string;
        error?: { description?: string };
      };

      if (!rzpRes.ok || !rzpJson.id) {
        return NextResponse.json(
          { error: rzpJson.error?.description ?? "Failed to create Razorpay order." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        mode: "razorpay",
        orderId: rzpJson.id,
        keyId: rzpKeyId,
        amount: rzpJson.amount ?? minorUnitAmount,
        currency: rzpJson.currency ?? currencyCode,
      });
    }

    // 2. Live Stripe Checkout Session (USD/EUR/GBP / Card / Apple Pay / Google Pay)
    const stripeKey = process.env.STRIPE_SECRET_KEY?.trim();

    if (provider === "stripe" && stripeKey) {
      const baseUrl = getAppUrl(request.headers.get("origin") ?? undefined);
      const safeReturn = returnUrl ? normalizeBaseUrl(returnUrl) : baseUrl;
      const separator = safeReturn.includes("?") ? "&" : "?";

      const form = new URLSearchParams();
      form.set("mode", "payment");
      form.set(
        "success_url",
        `${safeReturn}${separator}payment=success&session_id={CHECKOUT_SESSION_ID}`
      );
      form.set("cancel_url", `${safeReturn}${separator}payment=canceled`);
      form.set("metadata[restaurant_id]", restaurantId);
      form.set("metadata[order_id]", orderId);
      form.set("metadata[tip_amount]", String(tipAmount));
      form.set("metadata[split_share]", splitShareLabel ?? "Full Bill");
      form.set("line_items[0][quantity]", "1");
      form.set("line_items[0][price_data][currency]", currencyCode.toLowerCase());
      form.set("line_items[0][price_data][unit_amount]", String(minorUnitAmount));
      form.set(
        "line_items[0][price_data][product_data][name]",
        splitShareLabel ? `Table Bill (${splitShareLabel})` : "Restaurant Table Bill"
      );

      const stripeRes = await fetch("https://api.stripe.com/v1/checkout/sessions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${stripeKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: form.toString(),
      });

      const stripeJson = (await stripeRes.json()) as {
        id?: string;
        url?: string;
        error?: { message?: string };
      };

      if (!stripeRes.ok || !stripeJson.id || !stripeJson.url) {
        return NextResponse.json(
          { error: stripeJson.error?.message ?? "Failed to create Stripe session." },
          { status: 502 }
        );
      }

      return NextResponse.json({
        mode: "stripe",
        sessionId: stripeJson.id,
        checkoutUrl: stripeJson.url,
        amount: minorUnitAmount,
        currency: currencyCode,
      });
    }

    // 3. Demo Fallback when live provider keys are absent
    return NextResponse.json({
      mode: "demo",
      sessionId: `demo_pay_${crypto.randomBytes(8).toString("hex")}`,
      provider,
      amount,
      currency: currencyCode,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Order checkout initialization failed." },
      { status: 500 }
    );
  }
}
