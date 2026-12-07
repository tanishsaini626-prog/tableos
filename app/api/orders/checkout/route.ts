import crypto from "crypto";
import { NextResponse } from "next/server";
import { getAppUrl, normalizeBaseUrl } from "@/lib/env";
import { resolveGuestRazorpayCredentials } from "@/lib/payment-config";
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

const NOT_CONFIGURED_PAYLOAD = {
  code: "RESTAURANT_PAYMENTS_NOT_CONFIGURED",
  error:
    "Online payments are not enabled for this restaurant yet. Please choose Cash at Table.",
} as const;

function normalizeCurrencyCode(symbolOrCode: string): string {
  const s = symbolOrCode.trim();
  if (s === "₹" || s.toUpperCase() === "INR") return "INR";
  if (s === "$" || s.toUpperCase() === "USD") return "USD";
  if (s === "€" || s.toUpperCase() === "EUR") return "EUR";
  if (s === "£" || s.toUpperCase() === "GBP") return "GBP";
  return "USD";
}

/**
 * Lightweight public precheck so the guest Bill & Pay drawer knows whether
 * this restaurant has connected online payments or should default to Cash at Table.
 * Never returns secrets or credentials.
 */
export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get("restaurantId")?.trim();
    if (!restaurantId) {
      return NextResponse.json(
        { error: "Missing required query parameter: restaurantId." },
        { status: 400 }
      );
    }

    const admin = getSupabaseAdminClient();
    const rzpConfig = await resolveGuestRazorpayCredentials(restaurantId);
    const razorpayEnabled =
      rzpConfig.status === "ready" || rzpConfig.status === "demo";

    if (!admin) {
      const onlineEnabled = rzpConfig.status !== "unconfigured";
      return NextResponse.json({
        online_payments_enabled: onlineEnabled,
        onlinePaymentsEnabled: onlineEnabled,
        razorpayEnabled,
        stripeEnabled: onlineEnabled,
        mode: "demo",
      });
    }

    const { data: rest } = await admin
      .from("restaurants")
      .select("currency")
      .eq("id", restaurantId)
      .maybeSingle();

    const currencyCode = normalizeCurrencyCode(rest?.currency ?? "₹");
    const stripeEnabled = Boolean(process.env.STRIPE_SECRET_KEY?.trim());
    const onlineEnabled =
      currencyCode === "INR" ? razorpayEnabled : razorpayEnabled || stripeEnabled;

    return NextResponse.json({
      online_payments_enabled: onlineEnabled,
      onlinePaymentsEnabled: onlineEnabled,
      razorpayEnabled,
      stripeEnabled,
      mode: "live",
    });
  } catch {
    return NextResponse.json({
      online_payments_enabled: false,
      onlinePaymentsEnabled: false,
      razorpayEnabled: false,
      stripeEnabled: false,
      mode: "live",
    });
  }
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

    // 1. Per-Restaurant BYOK Razorpay Orders API (INR / UPI / Cards)
    if (provider === "razorpay") {
      const rzpConfig = await resolveGuestRazorpayCredentials(restaurantId);

      if (rzpConfig.status === "unconfigured") {
        return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
      }

      if (rzpConfig.status === "ready") {
        const authHeader = Buffer.from(
          `${rzpConfig.keyId}:${rzpConfig.keySecret}`
        ).toString("base64");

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
          keyId: rzpConfig.keyId,
          amount: rzpJson.amount ?? minorUnitAmount,
          currency: rzpJson.currency ?? currencyCode,
        });
      }
      // rzpConfig.status === "demo" falls through to Local Demo Mode below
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

    // In Supabase Production Mode, never allow unconfigured online providers to fall back to demo
    if (admin) {
      return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
    }

    // 3. Local Demo Mode Fallback (when Supabase env vars are blank)
    const demoRzpConfig = await resolveGuestRazorpayCredentials(restaurantId);
    if (demoRzpConfig.status === "unconfigured") {
      return NextResponse.json(NOT_CONFIGURED_PAYLOAD, { status: 400 });
    }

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
