/* ═══════════════════════════════════════════════════
   ui.js  —  UI, settings, admin dashboard
   Nexus v5 — Production Ready
═══════════════════════════════════════════════════ */

/* ── Modals ── */
function openModalById(id)       { document.getElementById(id).classList.remove('hidden'); }
function closeModalById(id)      { document.getElementById(id).classList.add('hidden'); }
function closeModal(e, id)       { if (e.target.id === id) closeModalById(id); }

/* ── Settings ── */
function openSettings() {
  const me = window.currentUser; if (!me) return;
  document.getElementById('settings-content').innerHTML = `
    <div class="modal-header"><h3>Settings</h3><button class="icon-btn" onclick="closeModalById('settings-modal')">✕</button></div>
    <div class="settings-profile">
      <div class="avatar lg" style="background:${me.color}">${me.avatar?`<img src="${me.avatar}"/>`:escHtml(me.initials||'?')}</div>
      <div style="min-width:0">
        <div class="settings-name">${escHtml(me.name||'')}</div>
        <div class="settings-email">${escHtml(me.email||'')}</div>
        <div class="settings-role-txt">${escHtml(me.designation||me.role||'')}${me.department?` · ${escHtml(me.department)}`:''}</div>
      </div>
    </div>
    <div class="settings-list">
      <button class="settings-item" onclick="openEditProfilePhoto()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M8 14s1.5 2 4 2 4-2 4-2"/><line x1="9" y1="9" x2="9.01" y2="9"/><line x1="15" y1="9" x2="15.01" y2="9"/></svg>
        Change Profile Photo
      </button>
      <button class="settings-item" onclick="openChangePw()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        Change Password
      </button>
      <button class="settings-item" onclick="manageNotifications()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>
        Notifications
      </button>
      <button class="settings-item danger" onclick="logout()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
        Sign Out
      </button>
    </div>`;
  openModalById('settings-modal');
}

function openEditProfilePhoto() {
  const me   = window.currentUser;
  const prev = document.getElementById('edit-avatar-preview');
  prev.innerHTML    = me.avatar ? `<img src="${me.avatar}"/>` : escHtml(me.initials||'?');
  prev.style.background = me.avatar ? '' : me.color;
  window._editAvatarDataURL = null;
  closeModalById('settings-modal');
  openModalById('edit-profile-modal');
}

function updateSidebarUser() {
  const me = window.currentUser; if (!me) return;
  const av = document.getElementById('my-avatar-sidebar');
  av.innerHTML       = me.avatar ? `<img src="${me.avatar}"/>` : escHtml(me.initials||'?');
  av.style.background = me.color || 'var(--accent)';
  document.getElementById('my-name-sidebar').textContent = me.name || '';
}

function manageNotifications() {
  if ('Notification' in window && Notification.permission === 'default')
    Notification.requestPermission().then(p => showToast(p === 'granted' ? 'Notifications enabled!' : 'Notifications blocked'));
  else showToast(`Notifications: ${Notification.permission||'not supported'}`);
}

/* ── Input ── */
function autoResize(el) { el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight, 140) + 'px'; }
function updateSendBtn() {
  const ta  = document.getElementById('message-input');
  const btn = document.getElementById('send-btn');
  btn.classList.toggle('active', ta.value.trim().length > 0);
}
function handleMsgKey(e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendOrEditMessage(); } }

/* ── Toolbar ── */
let _toolbarOpen = false;
function toggleToolbar() {
  _toolbarOpen = !_toolbarOpen;
  document.getElementById('input-toolbar').style.display = _toolbarOpen ? 'flex' : 'none';
  if (_toolbarOpen) closeEmojiPicker();
}
function closeToolbar() { _toolbarOpen = false; document.getElementById('input-toolbar').style.display = 'none'; }

/* ── Emoji ── */
const EMOJIS = ['😀','😂','🥲','😊','😍','🤩','😎','🥳','😅','😭','🤔','😤','🙄','😴','🤯','🥶','🤗','😬','🫡','🤫',
  '👋','👍','👎','🙌','👏','🤝','🫶','❤️','🧡','💛','💚','💙','💜','🔥','💯','✅','❌','⚡','🎉','🚀',
  '💡','🎯','📌','⚠️','🛠️','😺','🐶','🦄','🌟','☀️','🌙','🍕','☕','🎵','📱','🏆','💪','🙏','🎊','🎈'];
let _emojiOpen = false;
function buildEmojiGrid() {
  const g = document.getElementById('emoji-grid'); if (g.childElementCount) return;
  EMOJIS.forEach(e => { const b = document.createElement('button'); b.className = 'emoji-btn-item'; b.textContent = e; b.onclick = () => insertEmoji(e); g.appendChild(b); });
}
function toggleEmoji() { buildEmojiGrid(); _emojiOpen = !_emojiOpen; document.getElementById('emoji-picker').classList.toggle('hidden', !_emojiOpen); if (_emojiOpen) closeToolbar(); }
function closeEmojiPicker() { _emojiOpen = false; document.getElementById('emoji-picker').classList.add('hidden'); }
function insertEmoji(e) {
  const ta = document.getElementById('message-input');
  const s = ta.selectionStart, end = ta.selectionEnd;
  ta.value = ta.value.slice(0,s) + e + ta.value.slice(end);
  ta.selectionStart = ta.selectionEnd = s + e.length;
  ta.focus(); autoResize(ta); updateSendBtn();
}

/* ── Toast ── */
let _toastTimer = null;
function showToast(msg, dur = 2800) {
  const el = document.getElementById('toast'); el.textContent = msg; el.classList.remove('hidden');
  clearTimeout(_toastTimer); _toastTimer = setTimeout(() => el.classList.add('hidden'), dur);
}

/* ── Keyboard ── */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    ['new-chat-modal','create-group-modal','chat-info-modal','settings-modal','edit-profile-modal',
     'add-employee-modal','add-group-members-modal','requests-modal','change-pw-modal',
     'camera-modal','forward-modal'].forEach(closeModalById);
    closeEmojiPicker(); closeToolbar(); closeCtxMenu();
    if (inSelectMode) exitSelectMode();
    if (_editingMsgId) cancelEdit();
  }
});
document.addEventListener('click', e => {
  if (_emojiOpen && !e.target.closest('#emoji-picker') && !e.target.closest('.emoji-btn')) closeEmojiPicker();
});

/* ═══════════════════════════════════════════════════
   ADMIN DASHBOARD
═══════════════════════════════════════════════════ */
let _allEmployees = [];

function initAdminDashboard() {
  document.querySelectorAll('.screen').forEach(s => { s.classList.remove('active'); s.style.display = ''; });
  const el = document.getElementById('admin-screen'); el.classList.add('active'); el.style.display = 'flex';
  adminTab('employees');
}

/* Admin can jump into the chat interface and back */
async function adminOpenChat() {
  document.querySelectorAll('.screen').forEach(s => { s.classList.remove('active'); s.style.display = ''; });
  const appEl = document.getElementById('app-screen');
  appEl.classList.add('active'); appEl.style.display = 'flex';
  // Show the "back to dashboard" button for admins
  const backBtn = document.getElementById('admin-back-btn');
  if (backBtn) backBtn.style.display = '';
  updateSidebarUser();
  await loadChats();
}

function backToAdminDashboard() {
  initAdminDashboard();
}

function adminTab(tab) {
  document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.admin-nav-item').forEach(t => t.classList.remove('active'));
  document.getElementById('admin-tab-' + tab).classList.add('active');
  document.querySelectorAll('.admin-nav-item').forEach(btn => { if (btn.getAttribute('onclick')?.includes(`'${tab}'`)) btn.classList.add('active'); });
  if (tab === 'employees') loadEmployeeTable();
  if (tab === 'backup')    { loadBackupStats(); loadActivityLog(); }
  if (tab === 'settings')  loadAppSettings();
}

/* ── Employees ── */
async function loadEmployeeTable() {
  _allEmployees = await DB.getAll('users');
  renderEmployeeTable(_allEmployees);
}

function renderEmployeeTable(users) {
  const tbody = document.getElementById('employee-tbody'); tbody.innerHTML = '';
  users.sort((a, b) => a.name.localeCompare(b.name));
  users.forEach(u => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><div class="emp-avatar-cell">
        <div class="avatar sm" style="background:${u.color}">${u.avatar?`<img src="${u.avatar}"/>`:escHtml(u.initials||'?')}</div>
        <div><div style="font-weight:500">${escHtml(u.name)}</div>${u.isAdmin?'<div style="font-size:11px;color:var(--accent)">Admin</div>':''}</div>
      </div></td>
      <td style="font-family:var(--mono);font-size:13px">${escHtml(u.email)}</td>
      <td style="font-size:13px">${escHtml(u.designation||u.role||'—')}</td>
      <td style="font-size:13px;color:var(--t2)">${escHtml(u.department||'—')}</td>
      <td><span class="status-badge ${u.active?'active':'inactive'}">${u.active?'● Active':'● Inactive'}</span></td>
      <td><span style="font-size:12px;color:${u.canCreateGroup?'var(--green)':'var(--tm)'}">${u.canCreateGroup?'✓':'✗'}</span></td>
      <td><div class="table-actions">
        <button class="tbl-btn" onclick="openEditEmployee('${u.id}')">Edit</button>
        <button class="tbl-btn" onclick="downloadUserChat('${u.id}')">Chat</button>
        <button class="tbl-btn" onclick="resetEmployeePw('${u.id}')">Reset PW</button>
        ${u.active
          ? `<button class="tbl-btn danger" onclick="toggleEmpStatus('${u.id}',false)">Deactivate</button>`
          : `<button class="tbl-btn success" onclick="toggleEmpStatus('${u.id}',true)">Activate</button>`}
        ${!u.isAdmin ? `<button class="tbl-btn danger" onclick="deleteEmployee('${u.id}')">Delete</button>` : ''}
      </div></td>`;
    tbody.appendChild(tr);
  });
}

function filterEmployees(q) {
  const l = q.toLowerCase();
  renderEmployeeTable(_allEmployees.filter(u =>
    u.name.toLowerCase().includes(l) || u.email.toLowerCase().includes(l) ||
    (u.designation||'').toLowerCase().includes(l) || (u.department||'').toLowerCase().includes(l)
  ));
}

function openAddEmployee() {
  ['emp-name','emp-email','emp-designation','emp-department','emp-password'].forEach(id => document.getElementById(id).value = '');
  document.getElementById('emp-can-group').checked = false;
  document.getElementById('emp-is-admin').checked  = false;
  document.getElementById('add-emp-error').classList.add('hidden');
  document.getElementById('add-emp-id').value = '';
  document.querySelector('#add-employee-modal .modal-header h3').textContent = 'Add Employee';
  openModalById('add-employee-modal');
}

async function openEditEmployee(uid) {
  const u = await DB.get('users', uid); if (!u) return;
  document.getElementById('emp-name').value        = u.name || '';
  document.getElementById('emp-email').value       = u.email || '';
  document.getElementById('emp-designation').value = u.designation || u.role || '';
  document.getElementById('emp-department').value  = u.department || '';
  document.getElementById('emp-password').value    = '';
  document.getElementById('emp-can-group').checked = !!u.canCreateGroup;
  document.getElementById('emp-is-admin').checked  = !!u.isAdmin;
  document.getElementById('add-emp-error').classList.add('hidden');
  document.getElementById('add-emp-id').value = uid;
  document.querySelector('#add-employee-modal .modal-header h3').textContent = 'Edit Employee';
  openModalById('add-employee-modal');
}

async function saveEmployee() {
  const uid         = document.getElementById('add-emp-id').value;
  const name        = document.getElementById('emp-name').value.trim();
  const email       = document.getElementById('emp-email').value.trim().toLowerCase();
  const designation = document.getElementById('emp-designation').value.trim();
  const department  = document.getElementById('emp-department').value.trim();
  const password    = document.getElementById('emp-password').value;
  const canGroup    = document.getElementById('emp-can-group').checked;
  const isAdmin     = document.getElementById('emp-is-admin').checked;
  const errEl       = document.getElementById('add-emp-error');
  errEl.classList.add('hidden');
  if (!name || !email) { showErr(errEl, 'Name and email are required.'); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showErr(errEl, 'Enter a valid email.'); return; }

  if (uid) {
    const u = await DB.get('users', uid); if (!u) return;
    u.name = name; u.email = email; u.designation = designation; u.department = department;
    u.canCreateGroup = canGroup; u.isAdmin = isAdmin; u.initials = getInitials(name);
    if (password) u.password = password;
    await DB.put('users', u);
    await DB.logActivity('Admin', `Employee updated: ${name}`);
  } else {
    if (!password) { showErr(errEl, 'Password is required for new accounts.'); return; }
    const existing = await DB.getAll('users');
    if (existing.find(u => u.email === email)) { showErr(errEl, 'Email already exists.'); return; }
    const u = { id:'u_'+Date.now(), email, password, name, designation, department, isAdmin, active:true, canCreateGroup:canGroup, initials:getInitials(name), color:randomColor(), avatar:'', createdAt:Date.now() };
    await DB.put('users', u);
    await DB.logActivity('Admin', `Employee created: ${name} (${email})`);
  }
  closeModalById('add-employee-modal'); loadEmployeeTable(); showToast('Saved ✓');
}

/* Download all chats for a specific user */
async function downloadUserChat(uid) {
  const u = await DB.get('users', uid); if (!u) return;
  const allMsgs  = await DB.getAll('messages');
  const allChats2 = await DB.getAll('chats');
  const userChats = allChats2.filter(c => c.members && c.members.includes(uid));
  const chatIds   = new Set(userChats.map(c => c.id));
  const userMsgs  = allMsgs.filter(m => chatIds.has(m.chatId));
  const users     = await DB.getAll('users');
  const userMap   = {};
  users.forEach(x => { userMap[x.id] = x.name; });

  // Build readable text export
  let text = `Nexus Chat Export — ${u.name} (${u.email})\nExported: ${new Date().toLocaleString()}\n${'═'.repeat(60)}\n\n`;
  for (const chat of userChats) {
    const msgs = userMsgs.filter(m => m.chatId === chat.id).sort((a,b) => a.at - b.at);
    const d    = chat.type === 'group' ? chat.name : 'DM with ' + (chat.members.filter(id=>id!==uid).map(id=>userMap[id]||id).join(', '));
    text += `\n${d}\n${'─'.repeat(40)}\n`;
    msgs.forEach(m => {
      const sender = userMap[m.senderId] || m.senderId;
      const time   = new Date(m.at).toLocaleString();
      if (m.deleted) text += `[${time}] ${sender}: [Deleted message]\n`;
      else if (m.type === 'text') text += `[${time}] ${sender}: ${m.text}\n`;
      else text += `[${time}] ${sender}: [${m.type.toUpperCase()}: ${m.fileName||m.text||''}]\n`;
    });
    text += '\n';
  }

  const blob = new Blob([text], { type: 'text/plain' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = `nexus-chat-${u.name.replace(/\s+/g,'-')}-${new Date().toISOString().slice(0,10)}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  await DB.logActivity('Admin', `Chat export for ${u.name} by ${window.currentUser.name}`);
  showToast('Chat downloaded ✓');
}

async function toggleEmpStatus(uid, active) {
  const u = await DB.get('users', uid); if (!u) return;
  u.active = active; await DB.put('users', u);
  await DB.logActivity('Admin', `Account ${active?'activated':'deactivated'}: ${u.name}`);
  loadEmployeeTable(); showToast(`Account ${active?'activated':'deactivated'}`);
}

async function deleteEmployee(uid) {
  const u = await DB.get('users', uid); if (!u) return;
  if (!confirm(`Permanently delete account for ${u.name}? This cannot be undone.`)) return;
  await DB.delete('users', uid);
  await DB.logActivity('Admin', 'Account deleted: ' + u.name);
  loadEmployeeTable(); showToast('Account deleted');
}

async function resetEmployeePw(uid) {
  const newPw = prompt('Set new password (min 6 chars):');
  if (!newPw || newPw.trim().length < 4) { showToast('Password too short'); return; }
  const u = await DB.get('users', uid); if (!u) return;
  u.password = newPw.trim(); await DB.put('users', u);
  await DB.logActivity('Admin', 'Password reset for: ' + u.name);
  showToast('Password reset ✓');
}

/* ── Backup ── */
async function loadBackupStats() {
  const [msgs, chats, users] = await Promise.all([DB.getAll('messages'), DB.getAll('chats'), DB.getAll('users')]);
  document.getElementById('backup-stats').innerHTML =
    `<strong>${msgs.length}</strong> total messages (deleted messages preserved for audit)<br/>` +
    `<strong>${chats.length}</strong> chats &nbsp;·&nbsp; <strong>${users.length}</strong> accounts<br/>` +
    `Last refresh: ${new Date().toLocaleString()}`;
}

async function exportAllChats() {
  const [msgs, chats, users, reqs] = await Promise.all([DB.getAll('messages'), DB.getAll('chats'), DB.getAll('users'), DB.getAll('dmRequests')]);
  const data = {
    exportedAt:  new Date().toISOString(),
    exportedBy:  window.currentUser?.name,
    note:        'Deleted messages preserved with deleted:true for audit. Passwords excluded.',
    messages:    msgs,
    chats,
    dmRequests:  reqs,
    users:       users.map(({ password, ...rest }) => rest)
  };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a    = document.createElement('a');
  a.href     = URL.createObjectURL(blob);
  a.download = `nexus-full-backup-${new Date().toISOString().slice(0,10)}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  await DB.logActivity('Admin', 'Full backup exported by ' + window.currentUser?.name);
  showToast('Backup downloaded ✓');
}

async function loadActivityLog() {
  const d = await DB.open();
  const logs = await new Promise((res, rej) => {
    const tx = d.transaction('activityLog', 'readonly');
    const r  = tx.objectStore('activityLog').getAll();
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  const el = document.getElementById('activity-log'); el.innerHTML = '';
  logs.reverse().slice(0, 100).forEach(l => {
    const item = document.createElement('div'); item.className = 'log-item';
    item.innerHTML = `<span style="color:var(--accent);font-size:12px;font-weight:600;flex-shrink:0">${escHtml(l.action)}</span><span style="flex:1">${escHtml(l.detail)}</span><span class="log-time">${formatTime(l.at)}</span>`;
    el.appendChild(item);
  });
  if (!logs.length) el.innerHTML = '<div style="color:var(--tm);font-size:13px;padding:8px">No activity yet</div>';
}

function loadAppSettings() {
  DB.getMeta('companyName').then(v => { if (v) document.getElementById('company-name').value = v; });
  DB.getMeta('companyDomain').then(v => { if (v) document.getElementById('company-domain').value = v; });
}

async function saveAppSetting(key, val) { await DB.setMeta(key, val); }
