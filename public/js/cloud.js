// Saves course progress to the student's account so it follows them to any device.
window.GH_CLOUD = (function () {
  let timer = null, pending = null, courseId = sessionStorage.getItem('gh-course');
  window.GH_TIER = sessionStorage.getItem('gh-tier') || 'essentials';

  // No course session on this tab? Go through /learn to check sign-in and load progress.
  if (!courseId) { location.replace('/learn'); }

  async function push() {
    if (!pending || !courseId) return;
    const state = pending; pending = null;
    try {
      const sb = await GH.ready;
      const { data: { session } } = await sb.auth.getSession();
      if (!session) return location.replace('/login');
      const { error } = await sb.from('progress').upsert({
        user_id: session.user.id, course_id: courseId, state, updated_at: new Date().toISOString()
      });
      if (error) { console.warn('Progress save failed, will retry', error); pending = pending || state; }
    } catch (e) { pending = pending || state; }
  }

  function save(S) {
    pending = JSON.parse(JSON.stringify(S));
    clearTimeout(timer);
    timer = setTimeout(push, 1200);
  }

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') push(); });
  window.addEventListener('pagehide', push);
  return { save, flush: push };
})();
