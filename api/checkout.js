// Starts a Stripe Checkout for Essentials, Complete or the Upgrade.
import Stripe from 'stripe';

const PRICES = {
  essentials: () => process.env.STRIPE_PRICE_ESSENTIALS,
  complete: () => process.env.STRIPE_PRICE_COMPLETE,
  upgrade: () => process.env.STRIPE_PRICE_UPGRADE
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const product = String(body.product || '').toLowerCase();
    if (!PRICES[product]) return res.status(400).json({ error: 'Unknown product' });
    const price = PRICES[product]();
    if (!price) return res.status(500).json({ error: 'Price not set up yet' });

    const avatar = String(body.avatar || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const email = String(body.email || '').trim().slice(0, 200);
    const origin = process.env.SITE_URL || `https://${req.headers.host}`;

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price, quantity: 1 }],
      customer_email: email || undefined,
      allow_promotion_codes: true,
      success_url: `${origin}/welcome?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/${avatar ? '?a=' + avatar : ''}`,
      metadata: {
        school: 'golden-hour',
        course: 'golden-hour-ugc-academy',
        product,
        avatar
      }
    });
    res.status(200).json({ url: session.url });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Could not start checkout' });
  }
}
