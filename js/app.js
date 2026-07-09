/* ═══════════════════════════════════════════════════
   app.js  —  Boot
   Nexus v5 — Production Ready
═══════════════════════════════════════════════════ */

async function boot() {
  await seedDemoData();
  const uid = await DB.getMeta('currentUserId');
  if (uid) {
    const user = await DB.get('users', uid);
    if (user && user.active) {
      window.currentUser = user;
      if (user.isAdmin) { initAdminDashboard(); }
      else              { await initApp(); }
      return;
    }
  }
  document.getElementById('auth-screen').classList.add('active');
}

async function initApp() {
  const me = window.currentUser; if (!me) return;
  document.querySelectorAll('.screen').forEach(s => { s.classList.remove('active'); s.style.display = ''; });
  const appEl = document.getElementById('app-screen');
  appEl.classList.add('active'); appEl.style.display = 'flex';
  updateSidebarUser();
  await loadChats();
  if ('Notification' in window && Notification.permission === 'default')
    setTimeout(() => Notification.requestPermission(), 3000);
  if ('serviceWorker' in navigator)
    navigator.serviceWorker.register('sw.js').catch(() => {});
}

window.addEventListener('DOMContentLoaded', boot);
