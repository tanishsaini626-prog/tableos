import { NextResponse } from "next/server";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { getOptionalStaffOrOwner } from "@/lib/server-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface ReceiptItemPayload {
  name: string;
  guestName: string;
  quantity: number;
  lineTotal: number;
}

interface ReceiptSnapshotPayload {
  restaurantName: string;
  logoUrl?: string | null;
  brandColor?: string;
  currency: string;
  tableLabel: string;
  items: ReceiptItemPayload[];
  subtotal: number;
  taxAmount: number;
  tipAmount: number;
  totalAmount: number;
  paymentMethod: string;
  paidAt: string;
}

interface SendReceiptRequest {
  email: string;
  restaurantId: string;
  orderId: string;
  receiptSnapshot?: ReceiptSnapshotPayload;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function fmt(amount: number, currency: string): string {
  if (currency === "₹") {
    return `₹${amount.toLocaleString("en-IN", {
      minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
      maximumFractionDigits: 2,
    })}`;
  }
  return `${currency}${amount.toFixed(2)}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderThermalReceiptHtml(data: ReceiptSnapshotPayload): string {
  const accent = data.brandColor || "#F25C2A";
  const rowsHtml = data.items
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px 0; font-size: 13px; color: #141413;">
          <strong>${item.quantity}×</strong> ${escapeHtml(item.name)}
          <span style="display: inline-block; margin-left: 6px; padding: 1px 6px; border-radius: 4px; background: #F1F0EC; color: #575651; font-size: 11px;">${escapeHtml(item.guestName)}</span>
        </td>
        <td style="padding: 8px 0; font-size: 13px; color: #141413; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
          ${fmt(item.lineTotal, data.currency)}
        </td>
      </tr>`
    )
    .join("");

  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0; padding:24px 12px; background:#F8F7F4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
  <table role="presentation" cellpadding="0" cellspacing="0" width="100%" style="max-width:440px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E5E0; border-radius:16px; overflow:hidden;">
    <tr>
      <td style="padding:24px 24px 16px; text-align:center; border-bottom:2px dashed #E5E5E0;">
        ${
          data.logoUrl
            ? `<img src="${escapeHtml(data.logoUrl)}" alt="${escapeHtml(data.restaurantName)}" style="width:48px; height:48px; border-radius:12px; object-fit:cover; margin-bottom:8px;" />`
            : `<div style="display:inline-block; width:40px; height:40px; line-height:40px; border-radius:12px; background:${accent}; color:#FFFFFF; font-weight:800; font-size:18px; margin-bottom:8px;">${escapeHtml(data.restaurantName.charAt(0).toUpperCase())}</div>`
        }
        <h1 style="margin:0; font-size:18px; font-weight:800; letter-spacing:0.04em; text-transform:uppercase; color:#141413;">
          ${escapeHtml(data.restaurantName)}
        </h1>
        <p style="margin:4px 0 0; font-size:12px; color:#575651; font-family: ui-monospace, SFMono-Regular, Menlo, monospace;">
          ${escapeHtml(data.tableLabel)} · ${escapeHtml(data.paidAt)}
        </p>
        <div style="display:inline-block; margin-top:10px; padding:4px 10px; border-radius:999px; background:#DCFCE7; color:#15803D; font-size:11px; font-weight:700;">
          PAID · ${escapeHtml(data.paymentMethod)}
        </div>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px; border-bottom:2px dashed #E5E5E0;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
          ${rowsHtml}
        </table>
      </td>
    </tr>
    <tr>
      <td style="padding:16px 24px 24px;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size:13px;">
          <tr>
            <td style="padding:4px 0; color:#575651;">Subtotal</td>
            <td style="padding:4px 0; text-align:right; color:#141413;">${fmt(data.subtotal, data.currency)}</td>
          </tr>
          <tr>
            <td style="padding:4px 0; color:#575651;">Tax</td>
            <td style="padding:4px 0; text-align:right; color:#141413;">${fmt(data.taxAmount, data.currency)}</td>
          </tr>
          <tr>
            <td style="padding:4px 0; color:#575651;">Tip</td>
            <td style="padding:4px 0; text-align:right; color:#141413;">${fmt(data.tipAmount, data.currency)}</td>
          </tr>
          <tr>
            <td style="padding:12px 0 0; font-size:16px; font-weight:800; color:#141413; border-top:1px solid #E5E5E0;">TOTAL PAID</td>
            <td style="padding:12px 0 0; font-size:16px; font-weight:800; text-align:right; color:${accent}; border-top:1px solid #E5E5E0;">${fmt(data.totalAmount, data.currency)}</td>
          </tr>
        </table>
        <p style="margin:20px 0 0; text-align:center; font-size:11px; color:#8C8A82;">
          Thank you for dining with ${escapeHtml(data.restaurantName)} · Powered by TableOS
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

async function loadReceiptFromSupabase(
  restaurantId: string,
  orderId: string
): Promise<ReceiptSnapshotPayload | null> {
  const admin = getSupabaseAdminClient();
  if (!admin) return null;

  const [restRes, orderRes, itemsRes, menuRes] = await Promise.all([
    admin.from("restaurants").select("*").eq("id", restaurantId).maybeSingle(),
    admin
      .from("orders")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("id", orderId)
      .maybeSingle(),
    admin
      .from("order_items")
      .select("*")
      .eq("restaurant_id", restaurantId)
      .eq("order_id", orderId),
    admin.from("menu_items").select("id, name").eq("restaurant_id", restaurantId),
  ]);

  if (!restRes.data || !orderRes.data) return null;

  const tableRes = await admin
    .from("floor_tables")
    .select("label, table_number")
    .eq("id", orderRes.data.table_id)
    .maybeSingle();

  const menuMap = new Map<string, string>(
    ((menuRes.data ?? []) as Array<{ id: string; name: string }>).map((m) => [
      m.id,
      m.name,
    ])
  );

  return {
    restaurantName: restRes.data.name,
    logoUrl: restRes.data.logo_url,
    brandColor: restRes.data.brand_color,
    currency: restRes.data.currency,
    tableLabel:
      tableRes.data?.label ??
      (tableRes.data ? `Table ${tableRes.data.table_number}` : "Table"),
    items: (
      (itemsRes.data ?? []) as Array<{
        menu_item_id: string;
        guest_name: string;
        quantity: number;
        unit_price: number;
      }>
    ).map((i) => ({
      name: menuMap.get(i.menu_item_id) ?? "Dish",
      guestName: i.guest_name,
      quantity: i.quantity,
      lineTotal: Number(i.unit_price) * i.quantity,
    })),
    subtotal: Number(orderRes.data.subtotal),
    taxAmount: Number(orderRes.data.tax_amount),
    tipAmount: Number(orderRes.data.tip_amount),
    totalAmount: Number(orderRes.data.total_amount),
    paymentMethod: orderRes.data.payment_method ?? "Paid",
    paidAt: new Date(orderRes.data.created_at).toLocaleString(),
  };
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "receipts-send", 10, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as Partial<SendReceiptRequest>;
    const email = body.email?.trim() ?? "";

    if (!EMAIL_REGEX.test(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!body.restaurantId || !body.orderId) {
      return NextResponse.json(
        { error: "Missing restaurantId or orderId." },
        { status: 400 }
      );
    }

    // In Supabase Production Mode, allow restaurant owner/staff OR validate that the
    // requested order belongs to restaurantId and is already marked paid.
    const admin = getSupabaseAdminClient();
    if (admin) {
      const staffOrOwner = await getOptionalStaffOrOwner(request, body.restaurantId);
      const { data: orderRow } = await admin
        .from("orders")
        .select("id, status")
        .eq("restaurant_id", body.restaurantId)
        .eq("id", body.orderId)
        .maybeSingle();

      if (!orderRow) {
        return NextResponse.json(
          { error: "Order not found for this restaurant." },
          { status: 404 }
        );
      }

      if (!staffOrOwner && orderRow.status !== "paid") {
        return NextResponse.json(
          { error: "Receipts can only be emailed for paid orders." },
          { status: 403 }
        );
      }
    }

    const receiptData =
      (await loadReceiptFromSupabase(body.restaurantId, body.orderId)) ??
      body.receiptSnapshot ?? {
        restaurantName: "TableOS Restaurant",
        currency: "₹",
        tableLabel: "Table",
        items: [],
        subtotal: 0,
        taxAmount: 0,
        tipAmount: 0,
        totalAmount: 0,
        paymentMethod: "Paid",
        paidAt: new Date().toLocaleString(),
      };

    const html = renderThermalReceiptHtml(receiptData);
    const subject = `Your receipt from ${receiptData.restaurantName} (${fmt(
      receiptData.totalAmount,
      receiptData.currency
    )})`;

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() || "TableOS Receipts <receipts@tableos.app>";

    if (resendKey) {
      const resendRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject,
          html,
        }),
      });

      const resendJson = (await resendRes.json()) as {
        id?: string;
        message?: string;
        name?: string;
      };
      if (!resendRes.ok) {
        const msg = resendJson.message ?? "Failed to send email via Resend.";
        const isUnverifiedDomain =
          resendRes.status === 403 ||
          resendRes.status === 422 ||
          /domain|verify|verified|from address/i.test(msg);

        if (isUnverifiedDomain) {
          return NextResponse.json(
            {
              error: `Sender domain is not verified in Resend (${fromEmail}). Verify your domain in Resend or set RESEND_FROM_EMAIL to onboarding@resend.dev for testing.`,
              code: "RESEND_UNVERIFIED_DOMAIN",
            },
            { status: 422 }
          );
        }

        return NextResponse.json({ error: msg }, { status: 502 });
      }

      return NextResponse.json({
        mode: "live",
        sent: true,
        emailId: resendJson.id,
      });
    }

    // Demo fallback when RESEND_API_KEY is absent
    console.info(
      `[TableOS Demo Receipt] To: ${email} | Subject: ${subject} | Order: ${body.orderId}`
    );

    return NextResponse.json({
      mode: "demo",
      sent: true,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send digital receipt." },
      { status: 500 }
    );
  }
}
