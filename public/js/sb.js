// Shared helper: connects the page to Supabase using the public settings from /api/config.
window.GH = window.GH || {};
GH.COURSE_SLUG = 'golden-hour-ugc-academy';
GH.client = null;
GH.ready = (async function () {
  const r = await fetch('/api/config');
  const cfg = await r.json();
  if (!cfg.supabaseUrl || !cfg.supabaseAnonKey) throw new Error('Supabase is not set up yet');
  GH.client = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'gh-auth' }
  });
  return GH.client;
})();

GH.avatar = function () {
  try {
    const a = new URLSearchParams(location.search).get('a');
    if (a) localStorage.setItem('gh-avatar', JSON.stringify({ code: a, at: Date.now() }));
    const saved = JSON.parse(localStorage.getItem('gh-avatar') || 'null');
    if (saved && Date.now() - saved.at < 30 * 864e5) return saved.code; // remembered 30 days
  } catch (e) {}
  return '';
};

GH.checkout = async function (product, email) {
  const r = await fetch('/api/checkout', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ product, avatar: GH.avatar(), email: email || '' })
  });
  const j = await r.json();
  if (j.url) location.href = j.url;
  else alert('Sorry, checkout could not start. Please try again in a minute.');
};
