# rumi

**Split flat bills without chasing transfer screenshots.**

`rumi` is a consumer fintech web app built for shared living across Nigeria — flatmates, roommates, and anyone splitting household bills. Create a shared pot for prepaid electricity, shared MiFi/router data, or house rent & vendor bills, share one link in your flat group chat, and watch payments clear in real time. The second the pot hits **100%**, `rumi` automatically buys the electricity token, tops up the router SIM, or disburses the verified bank payout.

---

## Features

- **Prepaid Electricity Pots** — Validate IBEDC and other Nigerian Disco meter numbers upfront before anyone pays. At 100%, `rumi` purchases the units and surfaces the 20-digit prepaid token right on the pot page.
- **Shared MiFi & Router Data Pots** — Pull live MTN, Airtel, and Glo data bundles, split equally or custom across roommates, and auto-recharge the router SIM when funded.
- **Verified Rent & Vendor Payouts** — Verify recipient NUBAN account names before collecting funds and disburse directly once target is met.
- **Dedicated Pot Virtual Accounts** — Provision a dedicated NGN account number for any active pot so roommates can transfer straight from OPay, PalmPay, or any Nigerian bank app.
- **Multi-Rail Checkout** — Pay individual shares via Card, Bank Transfer, OPay, PalmPay, or USSD with server-side payment verification and IP-checked webhooks.
- **One-Click Cancel & Auto-Refund** — If plans change before a pot hits 100%, cancel the pot to automatically refund every roommate who already paid.
- **Real-Time Live Ledger** — Instant updates across every roommate's screen powered by Convex reactive queries.
- **Custom Clerk Authentication** — Full custom `/sign-in`, `/sign-up`, and `/sso-callback` flows (email/password, one-time email codes, password reset, MFA/client-trust verification, and Google SSO) built with `@clerk/nextjs` v7 Core 3 hooks.
- **Revolut-Inspired Consumer UI** — High-contrast monochrome surfaces, pill controls, interactive bill-mode previews, and a scroll-triggered 1-to-3 roommate hero transformation.

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Framework | [Next.js 16](https://nextjs.org) (App Router, Turbopack, Cache Components, `proxy.ts`) |
| UI & Styling | [React 19](https://react.dev), [Tailwind CSS v4](https://tailwindcss.com), [Motion](https://motion.dev), [Phosphor Icons](https://phosphoricons.com) |
| Typography | Self-hosted `Plus Jakarta Sans Variable`, `Geist Sans`, `Geist Mono` |
| Realtime Database | [Convex](https://convex.dev) (`pots`, `contributions`, `novacAuditLogs`) |
| Authentication | [Clerk](https://clerk.com) (`@clerk/nextjs` v7 Core 3 custom hooks + `clerkMiddleware`) |
| Payments & Bills | [Novac Payment API](https://novacpayment.com) (Checkout, Bills Payment, Bank Verify, Virtual Accounts, Refunds, Webhooks) |
| Runtime & Package Manager | [Bun](https://bun.sh) |

---

## Project Structure

```text
rumi/
├── convex/
│   ├── schema.ts               # Convex tables: pots, contributions, novacAuditLogs
│   ├── pots.ts                 # Queries & mutations for pots and roommate shares
│   └── audit.ts                # Live server-verified payment event stream
├── public/images/
│   ├── hero-center.jpg         # Hero full-bleed & center card portrait
│   ├── hero-left.jpg           # Hero left flanking roommate portrait
│   └── hero-right.jpg          # Hero right flanking roommate portrait
└── src/
    ├── proxy.ts                # Next.js 16 Clerk middleware boundary
    ├── app/
    │   ├── layout.tsx          # Root layout with ClerkProvider + ConvexClientProvider
    │   ├── page.tsx            # Consumer landing page
    │   ├── create/page.tsx     # 3-step Create Pot flow
    │   ├── pot/[slug]/page.tsx # Shareable live pot page & fulfillment receipt
    │   ├── sign-in/[[...sign-in]]/page.tsx
    │   ├── sign-up/[[...sign-up]]/page.tsx
    │   ├── sso-callback/page.tsx
    │   └── api/
    │       ├── novac/          # Providers, meter validation, bank verify
    │       ├── pots/           # Create pot, pay share, verify, virtual account, refund
    │       ├── payment/callback/
    │       └── webhooks/novac/ # IP-whitelisted Novac webhook handler
    ├── components/
    │   ├── RevolutHero.tsx     # 1-person to 3-people scroll-triggered hero animation
    │   ├── HomeClient.tsx      # Interactive pot modes, live pots grid, security section
    │   ├── Navbar.tsx          # Scroll-aware transparent-to-frosted consumer nav
    │   ├── CreatePotForm.tsx   # Meter/data/bank validated pot creation wizard
    │   ├── PotDetailClient.tsx # Shareable pot tracker, checkout, VA & refunds
    │   └── auth/               # AuthShell, CustomSignIn, CustomSignUp
    └── lib/
        ├── novac.ts            # Novac API client helpers
        ├── fulfillment.ts      # Auto-fulfillment trigger on 100% pot completion
        └── format.ts           # NGN currency & relative time formatters
```

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) `1.4+` (or Node.js `20.9+`)
- A [Convex](https://dashboard.convex.dev) project
- A [Clerk](https://dashboard.clerk.com) application
- [Novac](https://novacpayment.com) **test API keys** (`nc_testpk_` / `nc_testsk_` — live keys are intentionally blocked)

### 1. Clone & Install

```bash
git clone https://github.com/mahmudbuilds/rumi.git
cd rumi
bun install
```

### 2. Configure Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

| Variable | Description |
| --- | --- |
| `NEXT_PUBLIC_CONVEX_URL` | Convex deployment URL (populated by `bunx convex dev`) |
| `NOVAC_PUBLIC_KEY` | Novac **test** public key (`nc_testpk_...` — live keys are blocked) |
| `NOVAC_SECRET_KEY` | Novac **test** secret key (`nc_testsk_...` — live keys are blocked) |
| `NOVAC_BASE_URL` | Defaults to `https://api.novacpayment.com` |
| `NOVAC_BILLS_BASE_URL` | Defaults to `https://integrations.novacpayment.com` |
| `NOVAC_WEBHOOK_ALLOWED_IPS` | Allowed Novac webhook IP(s), defaults to `18.233.137.110` |
| `NEXT_PUBLIC_APP_URL` | Public origin for checkout callback (e.g. `http://localhost:3000`) |
| `CONVEX_SERVER_SECRET` | Optional HMAC signing secret shared between Next.js and Convex (defaults to `CLERK_SECRET_KEY`) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `CLERK_SECRET_KEY` | Clerk secret key (also set on your Convex deployment) |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | `/sign-in` |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | `/sign-up` |

### 3. Run Locally

Start Convex in one terminal:

```bash
bunx convex dev
```

Start Next.js in a second terminal:

```bash
bun run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## Verification & Production Build

```bash
bunx tsc --noEmit
bun run build
bun run start
```

---

## Deployment

1. Deploy your Convex backend with `bunx convex deploy`.
2. Deploy the Next.js app to [Vercel](https://vercel.com) and configure all environment variables from `.env.example` in Project Settings.
3. Point your Novac webhook URL to `https://<your-domain>/api/webhooks/novac` and update `NEXT_PUBLIC_APP_URL` to your production domain.
4. Configure your production Clerk instance keys and allowed redirect URLs (`/sign-in`, `/sign-up`, `/sso-callback`).
