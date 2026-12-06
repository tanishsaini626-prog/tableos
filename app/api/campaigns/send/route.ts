import { NextResponse } from "next/server";
import { getAppUrl } from "@/lib/env";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import { requireRestaurantRole } from "@/lib/server-auth";
import { getSupabaseAdminClient } from "@/lib/supabase-admin";

interface SendCampaignBody {
  restaurantId?: string;
  subject?: string;
  message?: string;
  promoCode?: string;
  restaurantName?: string;
  brandColor?: string;
  slug?: string;
  /** Used only in Local Demo Mode when customers live in localStorage */
  demoRecipientEmails?: string[];
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderCampaignHtml(params: {
  restaurantName: string;
  brandColor: string;
  subject: string;
  message: string;
  promoCode?: string;
  menuUrl: string;
}): string {
  const safeMessage = escapeHtml(params.message).replace(/\n/g, "<br />");
  return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="utf-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0; padding:24px 12px; background:#F8F7F4; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px; margin:0 auto; background:#FFFFFF; border:1px solid #E5E5E0; border-radius:20px; overflow:hidden;">
    <tr>
      <td style="padding:28px 28px 20px; background:${params.brandColor}; color:#FFFFFF; text-align:center;">
        <p style="margin:0; font-size:12px; font-weight:700; letter-spacing:0.1em; text-transform:uppercase; opacity:0.9;">
          Special Offer from ${escapeHtml(params.restaurantName)}
        </p>
        <h1 style="margin:10px 0 0; font-size:22px; font-weight:800; line-height:1.25;">
          ${escapeHtml(params.subject)}
        </h1>
      </td>
    </tr>
    <tr>
      <td style="padding:26px 28px; color:#141413; font-size:14px; line-height:1.6;">
        <p style="margin:0;">${safeMessage}</p>
        ${
          params.promoCode
            ? `<div style="margin:22px 0; padding:16px; border:2px dashed ${params.brandColor}; border-radius:14px; background:#F8F7F4; text-align:center;">
                <p style="margin:0; font-size:11px; text-transform:uppercase; letter-spacing:0.08em; color:#575651;">Use Code at Your Table</p>
                <p style="margin:6px 0 0; font-size:22px; font-weight:900; letter-spacing:0.12em; font-family:ui-monospace,SFMono-Regular,Menlo,monospace; color:${params.brandColor};">
                  ${escapeHtml(params.promoCode.toUpperCase())}
                </p>
              </div>`
            : ""
        }
        <div style="margin-top:24px; text-align:center;">
          <a href="${escapeHtml(params.menuUrl)}" style="display:inline-block; padding:12px 24px; border-radius:12px; background:${params.brandColor}; color:#FFFFFF; font-weight:700; font-size:13px; text-decoration:none;">
            Explore Live Menu →
          </a>
        </div>
        <p style="margin:24px 0 0; text-align:center; font-size:11px; color:#8C8A82;">
          You received this because you opted in for offers at ${escapeHtml(params.restaurantName)}.
        </p>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export async function POST(request: Request) {
  const rl = checkRateLimit(request, "campaigns-send", 10, 60_000);
  if (!rl.allowed) {
    return rateLimitExceededResponse(rl.retryAfterSeconds);
  }

  try {
    const body = (await request.json()) as SendCampaignBody;
    const restaurantId = body.restaurantId?.trim() ?? "";
    const subject = body.subject?.trim() ?? "";
    const message = body.message?.trim() ?? "";
    const promoCode = body.promoCode?.trim() || undefined;

    if (!restaurantId || !subject || !message) {
      return NextResponse.json(
        { error: "Missing required fields: restaurantId, subject, message." },
        { status: 400 }
      );
    }

    // Strictly owner-only
    const auth = await requireRestaurantRole(request, restaurantId, ["owner"]);
    if (!auth.ok) return auth.response;

    const admin = getSupabaseAdminClient();
    let restaurantName = body.restaurantName?.trim() || "TableOS Restaurant";
    let brandColor = body.brandColor?.trim() || "#F25C2A";
    let slug = body.slug?.trim() || "";
    let recipientEmails: string[] = [];

    if (admin) {
      const [restRes, custRes] = await Promise.all([
        admin
          .from("restaurants")
          .select("name, brand_color, slug")
          .eq("id", restaurantId)
          .maybeSingle(),
        admin
          .from("customers")
          .select("email")
          .eq("restaurant_id", restaurantId)
          .eq("marketing_opt_in", true)
          .not("email", "is", null),
      ]);

      if (restRes.data) {
        restaurantName = restRes.data.name;
        brandColor = restRes.data.brand_color || brandColor;
        slug = restRes.data.slug;
      }

      recipientEmails = Array.from(
        new Set(
          ((custRes.data ?? []) as Array<{ email: string | null }>)
            .map((c) => c.email?.trim().toLowerCase())
            .filter((e): e is string => Boolean(e))
        )
      );
    } else {
      recipientEmails = Array.from(
        new Set(
          (body.demoRecipientEmails ?? [])
            .map((e) => e.trim().toLowerCase())
            .filter(Boolean)
        )
      );
    }

    if (recipientEmails.length === 0) {
      return NextResponse.json(
        { error: "No opted-in customers with email addresses found." },
        { status: 400 }
      );
    }

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromEmail =
      process.env.RESEND_FROM_EMAIL?.trim() ||
      `${restaurantName} <offers@tableos.app>`;

    if (!resendKey) {
      console.info(
        `[TableOS Campaign Preview] Restaurant: ${restaurantName} | Subject: ${subject} | Recipients: ${recipientEmails.length}`
      );
      return NextResponse.json({
        ok: true,
        mode: "preview",
        recipientCount: recipientEmails.length,
        message: `Preview ready for ${recipientEmails.length} opted-in customer(s). Add RESEND_API_KEY to send live emails.`,
      });
    }

    const baseUrl = getAppUrl(request.headers.get("origin") ?? undefined);
    const menuUrl = slug ? `${baseUrl}/${slug}/table/T1` : baseUrl;
    const html = renderCampaignHtml({
      restaurantName,
      brandColor,
      subject,
      message,
      promoCode,
      menuUrl,
    });

    // Send individually (BCC-safe, respects privacy so guests never see each other's emails)
    let sentCount = 0;
    for (const toEmail of recipientEmails) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [toEmail],
          subject,
          html,
        }),
      });

      if (!res.ok) {
        const errJson = (await res.json()) as { message?: string };
        const msg = errJson.message ?? "Failed to send campaign email via Resend.";
        if (
          res.status === 403 ||
          res.status === 422 ||
          /domain|verify|verified/i.test(msg)
        ) {
          return NextResponse.json(
            {
              error: `Sender domain is not verified in Resend (${fromEmail}). Verify your domain or set RESEND_FROM_EMAIL=onboarding@resend.dev for testing.`,
              code: "RESEND_UNVERIFIED_DOMAIN",
            },
            { status: 422 }
          );
        }
        return NextResponse.json({ error: msg }, { status: 502 });
      }
      sentCount += 1;
    }

    return NextResponse.json({
      ok: true,
      mode: "live",
      recipientCount: recipientEmails.length,
      sentCount,
      message: `Offer sent to ${sentCount} opted-in customer(s)!`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to send offer campaign." },
      { status: 500 }
    );
  }
}
