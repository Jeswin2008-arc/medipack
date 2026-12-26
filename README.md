# MediPack — medicine management and home delivery

MediPack helps patients and families organize daily medicine packets, follow a 30, 60 or 90-day plan, and receive verified medicines at home. It has four role-based dashboards: Customer/Patient, Family/Caregiver, Pharmacy Partner and Administrator.

> **Medical safety:** MediPack does not recommend medicines, change treatment, or advise extra doses. A licensed pharmacy partner must verify the prescription before any medicine is packed or dispensed. A missed dose is never followed by “take an extra dose” advice.

## Live demo

| Destination | URL |
| --- | --- |
| Homepage / public site | https://medipack-w5p16x.freebuff.site |
| Login | https://medipack-w5p16x.freebuff.site/login |
| Customer dashboard | https://medipack-w5p16x.freebuff.site/customer |
| Caregiver dashboard | https://medipack-w5p16x.freebuff.site/caregiver |
| Pharmacy partner dashboard | https://medipack-w5p16x.freebuff.site/pharmacy |
| Administrator dashboard | https://medipack-w5p16x.freebuff.site/admin |
| Packet QR verification | https://medipack-w5p16x.freebuff.site/verify |
| Preview deployment | https://medipack-w5p16x-preview.freebuff.site |

All accounts are separate environments on preview and production. Data is created and seeded automatically on the first request.

### Demo login credentials

Password for every demo account: **`Demo@123`**

| Role | Email | What to try |
| --- | --- | --- |
| Customer (patient) | `max@medipack.demo` | Active 30-day plan, 4 medicines, daily packets, deliveries, printable labels/schedule, caregiver link, reorder. |
| Customer (second patient) | `priya@medipack.demo` | Paid 60-day order `MP-2026-1021` waiting for pharmacist prescription verification. |
| Family caregiver | `caregiver@medipack.demo` | Linked to Max Sharma (code `MAX-CARE-2026`); view schedule, packets, and missed-dose alerts. |
| Pharmacy partner (approved) | `pharmacy@medipack.demo` | Sunrise Pharmacy; review Priya’s prescription, enter batches, generate packets, print labels, update delivery status. |
| Pharmacy partner (pending) | `careplus@medipack.demo` | CarePlus Chemists; licence is pending admin approval, so order pages stay locked. |
| Administrator | `admin@medipack.demo` | Approve/reject pharmacies, view customers, orders, subscriptions, deliveries, complaints and pricing settings. |

### Suggested end-to-end demo

1. Log in as `pharmacy@medipack.demo` and open **Orders → MP-2026-1021**. Review the prescription image, verify it, enter a valid batch for each of Priya’s three medicines (expiry must be on or after the plan end date), generate daily packets, print labels, then move the order through Ready for dispatch → Out for delivery → Delivered.
2. Log in as `priya@medipack.demo` and open **Daily Packets**. The delivered plan now has dated, timed packets. Confirm a dose. A caregiver or the patient gets a notification. Scanning a packet label QR opens `/verify/{token}`.
3. Log in as `max@medipack.demo` and open **Plans & Orders → New order**. A 30, 60 or 90-day plan can use the saved verified prescription. Pay in demo mode. If the prescription is already verified, the order moves straight to packing; otherwise the pharmacy must verify it first.
4. Log in as `admin@medipack.demo` and approve or reject CarePlus Chemists in **Pharmacies**. A rejected or pending pharmacy cannot open order pages. Admin can also reply to the public contact-form messages in **Complaints**.

Demo payments are simulated and clearly labelled. No real payment credentials are stored in this repository.

## What is implemented

- Public landing page with all requested sections: hero “Never Miss Your Medicines Again”, How MediPack Works, Add Your Prescription, Organize Your Daily Packets, Verified Pharmacy Partners, Home Delivery, Subscription Plans, Family and Caregiver Support, FAQ and Contact Us.
- Signup, login, logout, forgot password and one-time reset tokens. Passwords use PBKDF2-SHA256 with per-password salts; sessions are HTTP-only, SameSite=Lax cookies.
- Role-restricted dashboard layouts and server-side access checks on every page and API.
- Patient profile, medicine list with morning/afternoon/night schedules and date ranges, prescription uploads, caregiver linking by code.
- 30/60/90-day plans with transparent pricing from admin settings:
  - medicine estimate = tablets per day × days × tablet rate (demo default ₹3);
  - packaging fee = ₹49 per 30 days;
  - delivery = ₹40, free for 60-day and 90-day plans.
- Order workflow: create order → pay → prescription verification → batch/expiry verification → packet generation → labels → ready for dispatch → out for delivery → delivered.
- Batch expiry must be on or after the plan end date. Packet expiry is the plan end date. All active medicines must cover the entire plan period before checkout.
- Daily packets with QR tokens, a printable label sheet per day or all days, a printable schedule and a printable invoice. A dose can be confirmed only after delivery.
- Missed-dose detection (one hour after scheduled time) with neutral, safe messaging. Refill and subscription-ending reminders. No extra-dose instructions.
- Caregiver dashboard with linked patients, schedules, alerts and notifications. Caregivers can be unlinked by either side.
- Pharmacy onboarding with licence upload, admin approval/rejection, and a locked gate until approved. Changing licence details resets status to pending.
- Admin dashboard: customer list and enable/disable, pharmacy approvals, all orders, subscriptions, deliveries, complaints/contact messages, pricing and support settings, audit log.
- Protected file serving: prescriptions are visible only to the patient, linked caregivers, the assigned pharmacy and admins; licence files only to the pharmacy owner and admins.
- Razorpay readiness: when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set on the Worker, checkout creates a Razorpay order and verifies the payment signature. Without keys it runs in clearly labelled demo mode.

## Tech stack

- Next.js 16.4.1 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS v4
- Cloudflare Workers via `@opennextjs/cloudflare` + Wrangler (Sites hosting)
- Cloudflare D1 for SQL and R2 for prescription/licence files in the live demo
- `lucide-react` icons, `qrcode` for packet label QR codes
- Custom cookie auth in the live demo: PBKDF2 password hashing, hashed session tokens stored in D1

## Database: live demo vs Supabase

**Important disclosure:** the deployed live demo at `https://medipack-w5p16x.freebuff.site` does **not** run on Supabase. No Supabase project URL/keys were available in this environment, and the hosting setup provides Cloudflare D1 and R2. The live app therefore uses D1 + R2 with custom cookie sessions. All application data lives in D1 tables and files in R2.

The full **Supabase PostgreSQL schema is provided** at [`supabase/schema.sql`](supabase/schema.sql). It includes:

- `users`, `patient_profiles`, `caregiver_connections`, `pharmacies`, `prescriptions`, `medicines`, `medicine_schedules`, `subscriptions`, `orders`, `daily_packets`, `packet_items`, `medicine_batches`, `deliveries`, `notifications`, `payments`, `audit_logs`, `complaints`, `platform_settings`
- parity tables `sessions`, `password_resets`, `app_meta` (service-role only)
- UUID primary keys, `timestamptz` audit fields, foreign keys with delete behaviour, check constraints and indexes
- a trigger that creates a `public.users` profile (and patient profile for customers) from `auth.users` on signup; admin roles are never self-assigned from signup metadata
- RLS enabled on all tables with policies for patients, caregivers, approved pharmacies, admins, and public read access to settings/approved pharmacy listings
- private Storage buckets and policies for `prescriptions` and `pharmacy-licences`
- Realtime publication for `orders`, `daily_packets`, `deliveries`, `notifications` and `prescriptions`, with RLS applied to realtime events

### Set up Supabase

1. Create a project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New query**, paste the contents of `supabase/schema.sql`, and run it. This creates the tables, indexes, triggers, RLS policies, storage buckets, storage policies, realtime publication and default pricing settings.
3. In **Authentication → Providers**, enable Email. Configure the site URL and redirect URLs for your deployed app.
4. In **Storage**, confirm the private buckets `prescriptions` and `pharmacy-licences` exist (the SQL creates them).
5. Add these environment variables to your app host (values from **Project Settings → API**):
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (server only — never expose to the browser)
6. To run MediPack itself on Supabase instead of D1, replace the D1 data layer in `src/lib/db.ts`, `src/lib/data.ts`, `src/lib/orders.ts`, `src/lib/actions.ts` and `src/app/api/*` with Supabase Auth + client queries, and move the prescription/licence file routes to Supabase Storage signed URLs. The current app code targets D1, so the Supabase SQL is not yet wired into the running demo.

### Live D1 schema and seeding

The D1 schema lives in `src/lib/schema.ts` and mirrors the Supabase tables using SQLite types. On the first request, `src/lib/db.ts` applies the schema and `src/lib/seed.ts` inserts the demo accounts and data. Demo prescription and licence SVGs are stored in R2 under `demo/`. Demo seeding is idempotent and runs once per database.

## Razorpay configuration

The demo payment path works without any keys. To switch to Razorpay:

1. Create Razorpay API keys in the Razorpay dashboard (use test mode first).
2. Add Worker secrets named `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` in the Sites project (Sites → Secrets). Do not put keys in source files or client-side environment variables.
3. Redeploy so the Worker receives the secrets. Checkout then creates a Razorpay order and verifies the HMAC signature server-side before marking the order paid.

If the keys are missing, the checkout screen explicitly shows that it is running in demo mode and no real money is charged.

## Local development

Requirements: Node.js 20+ (Node 24 used here), npm.

```bash
npm install
npm run dev
```

`next.config.ts` initialises `@opennextjs/cloudflare` with `freebuff.wrangler.jsonc`, so `next dev` uses local D1 (`DB`) and R2 (`FILES`) emulation. Data is seeded on the first page load.

Useful checks:

```bash
npx tsc --noEmit
npm run build
npm run lint
```

### Local Worker preview (closest to production)

The Sites tooling generates the OpenNext build:

```bash
# In this workspace's tooling:
# sites_setup { action: "prepare_next", siteId: "...", projectDirectory: "." }
npx wrangler dev --config freebuff.wrangler.jsonc --port 8787 --ip 127.0.0.1
```

`.open-next` and `freebuff-sites-build` are generated build output; do not edit them by hand. `freebuff.open-next.config.ts` and `freebuff.wrangler.jsonc` are generated by Sites and pin the adapter/Wrangler versions used for deployment.

Local D1 state is stored under `.wrangler/state` and can be removed to get a clean seed on the next request.

## Project layout

| Path | Purpose |
| --- | --- |
| `src/app/page.tsx` | Landing page with all public sections |
| `src/app/(auth)` routes: `login`, `signup`, `forgot-password`, `reset-password` | Authentication screens |
| `src/app/customer/*` | Patient dashboard, medicines, packets, plans/orders, checkout, deliveries, profile, support |
| `src/app/caregiver/*` | Caregiver overview, alerts, linked patient view, profile |
| `src/app/pharmacy/*` | Pharmacy overview, orders, order workflow, profile |
| `src/app/admin/*` | Admin overview, customers, pharmacies, orders, subscriptions, deliveries, complaints, settings |
| `src/app/print/*` | Printable labels, invoice and schedule (auth + ownership checked) |
| `src/app/verify/*` | Public packet QR verification |
| `src/app/api/auth/route.ts` | Login, signup, logout, forgot/reset password |
| `src/app/api/action/route.ts` | Authenticated business actions with role checks |
| `src/app/api/upload/route.ts` | Prescription and pharmacy licence upload to R2 |
| `src/app/api/file/route.ts` | Protected R2 file serving |
| `src/app/api/contact/route.ts` | Public contact form (HTML form + JSON) |
| `src/app/api/export/schedule/route.ts` | CSV medicine schedule export |
| `src/lib/*` | Schema, seed, D1 helpers, orders/packets workflow, auth, Razorpay, access rules |
| `supabase/schema.sql` | Supabase PostgreSQL schema with RLS, Storage and Realtime |

## Verification performed

Tested locally against the built Worker (`wrangler dev`, same build that was deployed):

- All six demo accounts log in; role dashboards load and wrong-role access redirects to `/dashboard`; signed-out access redirects to `/login`.
- Real-origin login/actions succeed; cross-origin requests return 403.
- Full pharmacy workflow on a seeded/test order: verify prescription → add batches → generate packets → print labels (QR codes render) → ready for dispatch → out for delivery → delivered → patient confirms a packet.
- New 90-day order pricing (₹1,767 for 6 tablets/day) and packet generation (270 packets, 540 tablets) work; a new order on an already-verified prescription goes directly to packing after payment.
- Upload prescription → R2 storage → file access rules: owner and linked caregiver allowed; other customer, unrelated pharmacy and anonymous users blocked; licence file limited to owner/admin.
- Contact form saves a complaint and notifies admins; invalid input redirects with an error; admin can update complaints, settings, and approve pharmacies.
- Schedule CSV export allowed for the patient and linked caregiver; blocked for another patient.

Checked on the deployed preview and production URLs:

- Homepage returns 200 and renders the requested sections; D1 and R2 bindings are attached and the site is published.
- Customer, pharmacy and admin demo accounts log in; `/customer`, medicines, packets, new order, `/pharmacy`, seeded order `MP-2026-1021` with its review action, `/admin` and `/admin/pharmacies` return 200.
- Wrong-role redirect, signed-out redirect, pending-pharmacy gate and cross-origin 403 behave correctly.

Not exercised: real Razorpay payments, email delivery, Supabase Auth/RLS against a live Supabase project, or browser-based click-through. The Supabase SQL file was written for the Supabase deployment path and was not executed here.

## Known limitations

- Live demo uses D1/R2 and custom auth instead of Supabase; see the disclosure above.
- Payments run in demo mode until Razorpay keys are set. No live Razorpay transaction was tested.
- Email delivery is not connected. Notifications are in-app; the forgot-password screen shows the one-time reset link directly in demo mode.
- Delivery tracking is managed by pharmacy status updates; there is no courier API integration.
- Cart/checkout does not process partial plans or prorate mid-cycle changes; each order is a prepaid 30/60/90-day plan starting two days after ordering.
- No native mobile app; the web UI is responsive and elderly-friendly.
