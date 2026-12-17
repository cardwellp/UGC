// Starts a Stripe Checkout for Essentials, Complete or the Upgrade.
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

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

    // The $300 upgrade is only for people who already own Essentials
    if (product === 'upgrade') {
      const em = String(body.email || '').trim().toLowerCase();
      if (!em) return res.status(400).json({ error: 'Please sign in first' });
      const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
      const { data: course } = await db.from('courses').select('id').eq('slug', 'golden-hour-ugc-academy').single();
      const { data: enr } = await db.from('enrollments').select('tier').eq('course_id', course.id).eq('email', em).maybeSingle();
      if (!enr) return res.status(400).json({ error: 'Upgrade is for Essentials students' });
      if (enr.tier === 'complete') return res.status(400).json({ error: 'You already have Complete' });
    }

    const avatar = String(body.avatar || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    const email = String(body.email || '').trim().slice(0, 200);
    const origin = process.env.SITE_URL || `https://${req.headers.host}`;

    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      line_items: [{ price, quantity: 1 }],
      customer_email: email || undefined,
      allow_promotion_codes: true,
      success_url: product === 'upgrade' ? `${origin}/learn?upgraded=1` : `${origin}/welcome?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: product === 'upgrade' ? `${origin}/course` : `${origin}/${avatar ? '?a=' + avatar : ''}`,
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
