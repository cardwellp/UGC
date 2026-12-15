// Stripe calls this after a successful payment. It records the sale and gives the buyer access.
import Stripe from 'stripe';
import { createClient } from '@supabase/supabase-js';

export const config = { api: { bodyParser: false } };

function rawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(typeof c === 'string' ? Buffer.from(c) : c));
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);

  let event;
  try {
    const buf = await rawBody(req);
    event = stripe.webhooks.constructEvent(buf, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('Bad signature', err.message);
    return res.status(400).send('Bad signature');
  }

  if (event.type !== 'checkout.session.completed') return res.status(200).json({ ignored: event.type });

  const s = event.data.object;
  if (s.payment_status !== 'paid') return res.status(200).json({ waiting: true });

  const email = (s.customer_details?.email || s.customer_email || '').toLowerCase();
  const product = s.metadata?.product;
  const avatar = s.metadata?.avatar || null;
  if (!email || !product) return res.status(200).json({ skipped: 'missing email or product' });

  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false }
  });

  try {
    const { data: course, error: cErr } = await db
      .from('courses').select('id, school_id')
      .eq('slug', s.metadata?.course || 'golden-hour-ugc-academy').single();
    if (cErr) throw cErr;

    const { data: prod, error: pErr } = await db
      .from('products').select('grants_tier')
      .eq('course_id', course.id).eq('code', product).single();
    if (pErr) throw pErr;

    // Record the sale (ignored if Stripe sends the same event twice)
    const { error: oErr } = await db.from('orders').upsert({
      school_id: course.school_id,
      course_id: course.id,
      email,
      product_code: product,
      amount_cents: s.amount_total || 0,
      avatar_code: avatar,
      stripe_session_id: s.id
    }, { onConflict: 'stripe_session_id', ignoreDuplicates: true });
    if (oErr) throw oErr;

    // Give or raise access. Never lower someone from Complete to Essentials.
    const { data: existing } = await db
      .from('enrollments').select('id, tier, amount_cents, stripe_session_ids, avatar_code')
      .eq('course_id', course.id).eq('email', email).maybeSingle();

    if (existing) {
      if ((existing.stripe_session_ids || []).includes(s.id)) return res.status(200).json({ duplicate: true });
      const tier = existing.tier === 'complete' ? 'complete' : prod.grants_tier;
      const { error } = await db.from('enrollments').update({
        tier,
        amount_cents: (existing.amount_cents || 0) + (s.amount_total || 0),
        stripe_session_ids: [...(existing.stripe_session_ids || []), s.id],
        avatar_code: existing.avatar_code || avatar,
        updated_at: new Date().toISOString()
      }).eq('id', existing.id);
      if (error) throw error;
    } else {
      const { error } = await db.from('enrollments').insert({
        school_id: course.school_id,
        course_id: course.id,
        email,
        tier: prod.grants_tier,
        avatar_code: avatar,
        amount_cents: s.amount_total || 0,
        stripe_session_ids: [s.id]
      });
      if (error) throw error;
    }
    res.status(200).json({ ok: true });
  } catch (err) {
    console.error('Webhook DB error', err);
    res.status(500).json({ error: 'db' }); // Stripe will retry
  }
}
