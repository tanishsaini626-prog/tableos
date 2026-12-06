# TableOS — Production Deployment Checklist

TableOS runs out of the box in **Local Multi-Tenant Demo Mode** when environment variables are blank. Follow this checklist to enable full **Production Mode** (Supabase + Razorpay + Stripe + Resend + Vercel).

---

## 1. Local Environment (`.env.local`)

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

| Variable | Scope | Required? | Purpose |
| :--- | :--- | :--- | :--- |
| `NEXT_PUBLIC_APP_URL` | Client & Server | Recommended | Canonical base URL (e.g. `https://tableos.vercel.app`, trailing slashes are stripped automatically) |
| `NEXT_PUBLIC_SUPABASE_URL` | Client & Server | Yes (Prod) | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Client & Server | Yes (Prod) | Supabase publishable anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Yes (Prod) | Used by billing webhooks, order verification, and email receipts |
| `RAZORPAY_KEY_ID` | **Server-only** | Optional | Enables live INR UPI/Card guest payments & subscriptions |
| `RAZORPAY_KEY_SECRET` | **Server-only** | Optional | Signs Razorpay API calls & verifies payment signatures |
| `RAZORPAY_WEBHOOK_SECRET` | **Server-only** | Optional | Verifies `x-razorpay-signature` HMAC-SHA256 webhooks |
| `RAZORPAY_PLAN_PRO` / `RAZORPAY_PLAN_ENTERPRISE` | **Server-only** | Optional | Razorpay Subscription Plan IDs for Pro/Enterprise SaaS tiers |
| `STRIPE_SECRET_KEY` | **Server-only** | Optional | Enables live USD/EUR/GBP guest payments & SaaS subscriptions |
| `STRIPE_WEBHOOK_SECRET` | **Server-only** | Optional | Verifies `stripe-signature` via `stripe.webhooks.constructEvent` |
| `RESEND_API_KEY` | **Server-only** | Optional | Sends HTML thermal digital receipts via Resend |
| `RESEND_FROM_EMAIL` | **Server-only** | Optional | Verified sender address (defaults to `TableOS Receipts <receipts@tableos.app>`) |

> **Security note:** Never prefix server-only secrets with `NEXT_PUBLIC_`. Verify active integrations anytime at `GET /api/health` (returns booleans only, never raw keys).

---

## 2. Supabase Database, RLS & Realtime Setup

1. Create a new project in [Supabase](https://supabase.com/).
2. Open **SQL Editor** and run [`supabase/schema.sql`](./supabase/schema.sql) — this idempotently creates all 10 tables, indexes, `is_restaurant_member` / `has_restaurant_role` RLS policies, and enrolls all live tables in `supabase_realtime`.
3. Run [`supabase/seed.sql`](./supabase/seed.sql) right after to pre-seed the **Zaika** (`/demo/zaika`) and **Bella Napoli** (`/demo/bella-napoli`) demo tenants.
4. Under **Authentication → Providers → Email**, ensure Email auth is enabled. Add your production URL (`https://<your-domain>/onboarding`) under **Authentication → URL Configuration → Redirect URLs**.

---

## 3. Payment Webhooks & Email Sender

### Razorpay (INR)
- In Razorpay Dashboard → **Settings → Webhooks**, add:
  - **URL:** `https://<your-domain>/api/billing/webhook/razorpay`
  - **Events:** `subscription.activated`, `subscription.charged`, `subscription.pending`, `subscription.halted`, `subscription.cancelled`
  - Copy the webhook secret into `RAZORPAY_WEBHOOK_SECRET`.

### Stripe (USD / International)
- In Stripe Dashboard → **Developers → Webhooks**, add:
  - **Endpoint URL:** `https://<your-domain>/api/billing/webhook/stripe`
  - **Events:** `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`
  - Copy the signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.

### Resend (Email Receipts)
- Verify your sending domain in [Resend](https://resend.com/domains) and set `RESEND_FROM_EMAIL` (for initial testing without a verified domain, set `RESEND_FROM_EMAIL=onboarding@resend.dev`).

---

## 4. Deploy to Vercel

1. Push the repository to GitHub (Tip: on Windows, keep your local repo outside OneDrive, e.g. `C:\dev\cafe`, to avoid OneDrive file locks on `.next`).
2. Import the repository in [Vercel](https://vercel.com/new).
3. Add all environment variables from Section 1 in **Project Settings → Environment Variables**, setting `NEXT_PUBLIC_APP_URL` to your live `https://<your-domain>` URL.
4. Deploy and verify `GET https://<your-domain>/api/health` returns `"mode": "supabase"` and `true` for each configured service.
