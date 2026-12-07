import { NextResponse } from "next/server";
import { isValidRazorpayKeyId } from "@/lib/crypto";
import {
  clearOwnerPaymentConfig,
  getOwnerPaymentConfig,
  upsertOwnerPaymentConfig,
} from "@/lib/payment-config";
import { requireRestaurantRole } from "@/lib/server-auth";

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

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const config = await getOwnerPaymentConfig(restaurantId);
    return NextResponse.json(config);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load payment settings." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      restaurantId?: string;
      razorpayKeyId?: string;
      razorpayKeySecret?: string;
      onlinePaymentsEnabled?: boolean;
    };

    const restaurantId = body.restaurantId?.trim();
    if (!restaurantId) {
      return NextResponse.json(
        { error: "Missing required field: restaurantId." },
        { status: 400 }
      );
    }

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const trimmedKeyId = body.razorpayKeyId?.trim();
    if (trimmedKeyId && !isValidRazorpayKeyId(trimmedKeyId)) {
      return NextResponse.json(
        {
          error:
            "Invalid Razorpay Key ID. It must start with rzp_test_ or rzp_live_.",
        },
        { status: 400 }
      );
    }

    // If no existing config and no keyId provided, reject clearly
    const existing = await getOwnerPaymentConfig(restaurantId);
    if (!trimmedKeyId && !existing.razorpayKeyId) {
      return NextResponse.json(
        {
          error:
            "Please enter your Razorpay Key ID (starting with rzp_test_ or rzp_live_).",
        },
        { status: 400 }
      );
    }

    const trimmedSecret = body.razorpayKeySecret?.trim();
    if (!trimmedSecret && !existing.configured) {
      return NextResponse.json(
        { error: "Please enter your Razorpay Key Secret." },
        { status: 400 }
      );
    }

    const updated = await upsertOwnerPaymentConfig({
      restaurantId,
      razorpayKeyId: trimmedKeyId || existing.razorpayKeyId,
      razorpayKeySecret: trimmedSecret || null,
      onlinePaymentsEnabled: body.onlinePaymentsEnabled,
    });

    return NextResponse.json(updated);
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to save payment settings.";
    const status =
      message.includes("Please enter") || message.includes("Invalid Razorpay")
        ? 400
        : 500;
    return NextResponse.json({ error: message }, { status });
  }
}

export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const restaurantId = searchParams.get("restaurantId")?.trim();

    if (!restaurantId) {
      return NextResponse.json(
        { error: "Missing required query parameter: restaurantId." },
        { status: 400 }
      );
    }

    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const cleared = await clearOwnerPaymentConfig(restaurantId);
    return NextResponse.json(cleared);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to disconnect Razorpay." },
      { status: 500 }
    );
  }
}
