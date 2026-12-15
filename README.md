# Golden Hour Academy platform

Our own course platform. Golden Hour UGC Academy is school #1.

- **Students sign in with a 6-digit email code.** There are no passwords, so there are no password resets.
- **Payments** go through Stripe Checkout: Essentials $197, Complete $497, and an Upgrade for $300.
- **Each Instagram avatar gets its own link:** `yoursite.com/?a=CODE`. The code is saved with every sale.
- **Progress saves to the student's account,** so it follows them to any device.

## Pages
| Page | What it does |
|---|---|
| `/` | Sales page with the two tiers |
| `/login` | Email → 6-digit code → signed in |
| `/learn` | Checks the purchase, loads saved progress, opens the course |
| `/course` | The course itself |
| `/welcome` | Shown after paying |

## Settings to add in Vercel (Project → Settings → Environment Variables)
| Name | Where to find it | Secret? |
|---|---|---|
| `SUPABASE_URL` | Supabase → Project Settings → API → Project URL | no |
| `SUPABASE_ANON_KEY` | Supabase → API → `anon` `public` key | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase → API → `service_role` key | **YES: paste only into Vercel** |
| `STRIPE_SECRET_KEY` | Stripe → Developers → API keys → Secret key (`sk_test_…`) | **YES: paste only into Vercel** |
| `STRIPE_WEBHOOK_SECRET` | Stripe → Developers → Webhooks → your endpoint → Signing secret (`whsec_…`) | **YES: paste only into Vercel** |
| `STRIPE_PRICE_ESSENTIALS` | Stripe → Products → Essentials → price ID (`price_…`) | no |
| `STRIPE_PRICE_COMPLETE` | Stripe → Products → Complete → price ID | no |
| `STRIPE_PRICE_UPGRADE` | Stripe → Products → Upgrade → price ID | no |
| `SITE_URL` | Your site address, e.g. `https://goldenhourugc.com` (optional) | no |

The Stripe webhook should point to `https://YOURSITE/api/stripe-webhook` and listen for `checkout.session.completed`.
