/* ═══════════════════════════════════════════════════
   chat.js  —  All chat logic
   Nexus v5 — Production Ready
═══════════════════════════════════════════════════ */

let currentChatId  = null;
let allChats       = [];
let allUsers       = {};
let groupSelIDs    = new Set();
let addGroupSelIDs = new Set();
let searchResults  = [], searchIdx = 0;

/* ── Multi-select state ── */
let selectedMsgIds = new Set();
let inSelectMode   = false;

/* ── Chat filter ── */
let activeFilter = 'all';   // 'all' | 'unread' | 'favourites' | 'group' | 'dm' | custom:<id>
let customFilters = [];      // [{ id, name, chatIds:[] }]

/* ═══════════════════════
   LOAD & RENDER CHATS
═══════════════════════ */
async function loadChats() {
  const me   = window.currentUser;
  allChats   = await DB.getAll('chats');
  const users = await DB.getAll('users');
  users.forEach(u => { allUsers[u.id] = u; });
  allChats = allChats.filter(c => c.members && c.members.includes(me.id));
  allChats.sort((a, b) => (b.lastMessageAt || 0) - (a.lastMessageAt || 0));
  await loadCustomFilters();
  renderFilterTabs();
  applyFilter();
  await loadPendingBadge();
}

async function loadCustomFilters() {
  const me = window.currentUser;
  customFilters = (await DB.getMeta('customFilters_' + me.id)) || [];
}

async function saveCustomFilters() {
  const me = window.currentUser;
  await DB.setMeta('customFilters_' + me.id, customFilters);
}

function renderFilterTabs() {
  const bar = document.getElementById('filter-tabs');
  if (!bar) return;
  const builtins = [
    { f: 'all',        label: 'All' },
    { f: 'unread',     label: 'Unread' },
    { f: 'favourites', label: '★ Favourites' },
    { f: 'group',      label: 'Groups' },
    { f: 'dm',         label: 'Direct' },
  ];
  let html = '';
  builtins.forEach(b => {
    html += `<button class="filter-tab${activeFilter===b.f?' active':''}" data-f="${b.f}" onclick="setFilter('${b.f}')">${b.label}</button>`;
  });
  customFilters.forEach(cf => {
    const key = 'custom:' + cf.id;
    html += `<button class="filter-tab${activeFilter===key?' active':''}" data-f="${key}" onclick="setFilter('${key}')" oncontextmenu="event.preventDefault();editCustomFilter('${cf.id}')" title="Right-click to edit">${escHtml(cf.name)}</button>`;
  });
  html += `<button class="filter-tab filter-add" onclick="openFilterEditor()" title="Add custom filter">＋</button>`;
  bar.innerHTML = html;
}

function applyFilter() {
  const me = window.currentUser;
  let filtered = [...allChats];
  if (activeFilter === 'unread')     filtered = filtered.filter(c => (c.unread || 0) > 0);
  if (activeFilter === 'favourites') filtered = filtered.filter(c => c.favouritedBy && c.favouritedBy.includes(me.id));
  if (activeFilter === 'group')      filtered = filtered.filter(c => c.type === 'group');
  if (activeFilter === 'dm')         filtered = filtered.filter(c => c.type === 'dm');
  if (activeFilter.startsWith('custom:')) {
    const cf = customFilters.find(f => f.id === activeFilter.slice(7));
    filtered = cf ? filtered.filter(c => cf.chatIds.includes(c.id)) : filtered;
  }
  const q = document.getElementById('chat-search')?.value.trim().toLowerCase();
  if (q) filtered = filtered.filter(c => {
    const d = getChatDisplay(c);
    return d.name.toLowerCase().includes(q) || (c.lastMessage || '').toLowerCase().includes(q);
  });
  renderChatList(filtered);
}

function setFilter(f) {
  activeFilter = f;
  document.querySelectorAll('.filter-tab').forEach(t => t.classList.toggle('active', t.dataset.f === f));
  applyFilter();
}

function filterChats(q) { applyFilter(); }

/* ═══════════════════════
   CUSTOM FILTER EDITOR
═══════════════════════ */
let _editingFilterId = null;
let _filterChatSel   = new Set();

function openFilterEditor() {
  _editingFilterId = null;
  _filterChatSel   = new Set();
  document.getElementById('filter-name-input').value = '';
  document.querySelector('#filter-editor-modal .modal-header h3').textContent = 'New Filter';
  document.getElementById('filter-delete-btn').style.display = 'none';
  renderFilterChatPicker();
  openModalById('filter-editor-modal');
}

function editCustomFilter(id) {
  const cf = customFilters.find(f => f.id === id); if (!cf) return;
  _editingFilterId = id;
  _filterChatSel   = new Set(cf.chatIds);
  document.getElementById('filter-name-input').value = cf.name;
  document.querySelector('#filter-editor-modal .modal-header h3').textContent = 'Edit Filter';
  document.getElementById('filter-delete-btn').style.display = '';
  renderFilterChatPicker();
  openModalById('filter-editor-modal');
}

function renderFilterChatPicker() {
  const el = document.getElementById('filter-chat-picker');
  el.innerHTML = '';
  allChats.forEach(chat => {
    const d = getChatDisplay(chat);
    const item = document.createElement('div');
    item.className = 'contact-item' + (_filterChatSel.has(chat.id) ? ' selected' : '');
    item.innerHTML = `<div class="avatar sm" style="background:${d.color}">${d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials||'?')}</div>
      <div class="contact-meta"><div class="contact-name">${escHtml(d.name)}</div><div class="contact-role">${chat.type==='group'?'Group':'Direct message'}</div></div>
      ${_filterChatSel.has(chat.id)?'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>':''}`;
    item.onclick = () => {
      _filterChatSel.has(chat.id) ? _filterChatSel.delete(chat.id) : _filterChatSel.add(chat.id);
      renderFilterChatPicker();
    };
    el.appendChild(item);
  });
}

async function saveCustomFilter() {
  const name = document.getElementById('filter-name-input').value.trim();
  if (!name) { showToast('Enter a filter name'); return; }
  if (!_filterChatSel.size) { showToast('Select at least one chat'); return; }
  if (_editingFilterId) {
    const cf = customFilters.find(f => f.id === _editingFilterId);
    if (cf) { cf.name = name; cf.chatIds = [..._filterChatSel]; }
  } else {
    customFilters.push({ id: 'f_' + Date.now(), name, chatIds: [..._filterChatSel] });
  }
  await saveCustomFilters();
  renderFilterTabs();
  applyFilter();
  closeModalById('filter-editor-modal');
  showToast('Filter saved ✓');
}

async function deleteCustomFilter() {
  if (!_editingFilterId) return;
  if (!confirm('Delete this filter?')) return;
  customFilters = customFilters.filter(f => f.id !== _editingFilterId);
  await saveCustomFilters();
  if (activeFilter === 'custom:' + _editingFilterId) activeFilter = 'all';
  renderFilterTabs();
  applyFilter();
  closeModalById('filter-editor-modal');
  showToast('Filter deleted');
}

async function loadPendingBadge() {
  const me   = window.currentUser;
  const reqs = await DB.getByIndex('dmRequests', 'toId', me.id);
  const n    = reqs.filter(r => r.status === 'pending').length;
  const badge = document.getElementById('requests-badge');
  if (badge) { badge.textContent = n || ''; badge.classList.toggle('hidden', !n); }
}

function renderChatList(chats) {
  const el = document.getElementById('chat-list');
  el.innerHTML = '';
  if (!chats.length) {
    el.innerHTML = '<div class="chat-list-empty">No chats found</div>';
    return;
  }
  chats.forEach(c => el.appendChild(buildChatItem(c)));
}

function buildChatItem(chat) {
  const me  = window.currentUser;
  const div = document.createElement('div');
  div.className = 'chat-item' + (chat.id === currentChatId ? ' active' : '');
  div.dataset.id = chat.id;
  div.onclick = () => openChat(chat.id);
  const d    = getChatDisplay(chat);
  const fav  = chat.favouritedBy && chat.favouritedBy.includes(me.id);
  div.innerHTML = `
    <div class="avatar sm" style="background:${d.color}">${d.avatar ? `<img src="${d.avatar}"/>` : escHtml(d.initials||'?')}</div>
    <div class="chat-item-info">
      <div class="chat-item-top">
        <span class="chat-item-name">${escHtml(d.name)}${fav ? ' <span class="fav-star">★</span>' : ''}</span>
        <span class="chat-item-time">${formatTime(chat.lastMessageAt)}</span>
      </div>
      <div class="chat-item-bottom">
        <span class="chat-item-preview">${escHtml(chat.lastMessage || '')}</span>
        ${(chat.unread||0) > 0 ? `<div class="unread-badge">${chat.unread}</div>` : ''}
      </div>
    </div>`;
  return div;
}

function getChatDisplay(chat) {
  const me = window.currentUser;
  if (chat.type === 'dm') {
    const oid = chat.members.find(id => id !== me.id);
    const o   = allUsers[oid];
    if (o) return { name: o.name, initials: o.initials, color: o.color || '#555', avatar: o.avatar || '' };
  }
  const n = chat.name || 'Unnamed';
  return { name: n, initials: n.split(' ').map(w => w[0]).join('').slice(0,2).toUpperCase(), color: chat.color || '#6366f1', avatar: '' };
}

/* ═══════════════════════
   OPEN CHAT
═══════════════════════ */
async function openChat(chatId) {
  exitSelectMode();
  currentChatId = chatId; window.currentChatId = chatId;
  document.querySelectorAll('.chat-item').forEach(el => el.classList.toggle('active', el.dataset.id === chatId));
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  chat.unread = 0;
  await DB.put('chats', chat);
  applyFilter();
  document.getElementById('empty-state').classList.add('hidden');
  document.getElementById('chat-view').classList.remove('hidden');
  closeInChatSearch();

  const me = window.currentUser;
  const d  = getChatDisplay(chat);
  const av = document.getElementById('chat-avatar');
  av.innerHTML       = d.avatar ? `<img src="${d.avatar}"/>` : escHtml(d.initials);
  av.style.background = d.color;
  document.getElementById('chat-header-name').textContent = d.name;

  const isAdmin = chat.type === 'group' && chat.admins && chat.admins.includes(me.id);
  if (chat.type === 'group') {
    document.getElementById('chat-header-sub').textContent = chat.members.length + ' members';
  } else {
    const oid = chat.members.find(id => id !== me.id);
    const o   = allUsers[oid];
    document.getElementById('chat-header-sub').textContent = o ? (o.designation || 'Employee') : '';
  }

  const locked = chat.onlyAdminCanMessage && !isAdmin;
  document.getElementById('input-area').style.display   = locked ? 'none' : '';
  document.getElementById('chat-locked-banner').classList.toggle('hidden', !locked);

  if (window.innerWidth <= 640) document.getElementById('sidebar').classList.add('hidden-mobile');
  await loadMessages(chatId);
}

/* ═══════════════════════
   MESSAGES
═══════════════════════ */
async function loadMessages(chatId) {
  let msgs = await DB.getByIndex('messages', 'chatId', chatId);
  const me = window.currentUser;
  msgs = msgs.filter(m => !m.deletedFor || !m.deletedFor.includes(me.id));
  msgs.sort((a, b) => a.at - b.at);
  renderMessages(msgs);
  scrollToBottom();
}

const QUICK_REACTIONS = ['👍','❤️','😂','😮','😢','🔥','👏','🎉'];

function renderMessages(msgs) {
  const cont = document.getElementById('messages-inner');
  cont.innerHTML = '';
  let lastDate = null;
  msgs.forEach((msg, i) => {
    const me      = window.currentUser;
    const isSent  = msg.senderId === me.id;
    const sender  = allUsers[msg.senderId] || { name:'Unknown', initials:'?', color:'#555' };
    const chat    = allChats.find(c => c.id === msg.chatId);
    const isGroup = chat && chat.type === 'group';
    const isAdmin = chat && chat.admins && chat.admins.includes(me.id);

    const d = formatDate(msg.at);
    if (d !== lastDate) {
      const div = document.createElement('div');
      div.className = 'date-divider';
      div.innerHTML = `<span>${d}</span>`;
      cont.appendChild(div);
      lastDate = d;
    }

    const prev    = msgs[i-1];
    const grouped = prev && prev.senderId === msg.senderId && (msg.at - prev.at) < 120000;
    const row     = document.createElement('div');
    row.className  = `msg-row ${isSent?'sent':'recv'} ${grouped?'grouped':''}`;
    row.dataset.id = msg.id;

    /* Selection tap */
    row.onclick = e => {
      if (inSelectMode) { toggleMsgSelect(msg.id, row); return; }
    };

    /* Long press → enter select mode */
    let _lp;
    row.addEventListener('pointerdown', () => { _lp = setTimeout(() => { enterSelectMode(); toggleMsgSelect(msg.id, row); }, 600); });
    row.addEventListener('pointerup',   () => clearTimeout(_lp));
    row.addEventListener('pointermove', () => clearTimeout(_lp));

    /* Right click → context menu */
    row.oncontextmenu = e => { e.preventDefault(); showMsgContextMenu(e, msg, chat, isSent, isAdmin); };

    /* Avatar */
    let avHtml = '';
    if (!isSent && !grouped) avHtml = `<div class="msg-avatar" style="background:${sender.color}">${sender.avatar?`<img src="${sender.avatar}"/>`:escHtml(sender.initials||'?')}</div>`;
    else if (!isSent && grouped) avHtml = `<div class="msg-avatar" style="visibility:hidden"></div>`;

    /* Bubble body */
    let body = '';
    if (!isSent && isGroup && !grouped) body += `<div class="msg-sender">${escHtml(sender.name)}</div>`;

    if (msg.deleted) {
      body += `<div class="msg-text msg-deleted">🚫 This message was deleted</div>`;
    } else if (msg.type === 'image') {
      body += `<div class="msg-image"><img src="${msg.url}" loading="lazy" onclick="viewMedia('${msg.id}','image')"/></div>`;
    } else if (msg.type === 'video') {
      body += `<div class="msg-image"><video src="${msg.url}" controls controlsList="nodownload" oncontextmenu="return false"></video></div>`;
    } else if (msg.type === 'audio') {
      body += renderAudioBubble(msg);
    } else if (msg.type === 'file') {
      body += `<div class="msg-file" onclick="downloadFile('${msg.id}')">
        <svg class="file-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        <div><div class="file-name">${escHtml(msg.fileName)}</div><div class="file-size">${msg.fileSize||''}</div></div>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="margin-left:auto;color:var(--accent)"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
      </div>`;
    } else {
      if (msg.editedAt) body += `<div class="msg-text">${formatMsgText(msg.text)} <span class="edited-tag">(edited)</span></div>`;
      else              body += `<div class="msg-text">${formatMsgText(msg.text)}</div>`;
    }

    const statusIcon = isSent ? `<span class="msg-status read"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg></span>` : '';
    body += `<div class="msg-footer"><span class="msg-time">${formatTime(msg.at)}</span>${statusIcon}</div>`;

    if (msg.reactions && Object.keys(msg.reactions).length) {
      let r = '<div class="msg-reactions">';
      for (const [em, us] of Object.entries(msg.reactions)) {
        r += `<button class="reaction-pill${us.includes(me.id)?' mine':''}" onclick="toggleReaction('${msg.id}','${em}')">${em} ${us.length}</button>`;
      }
      r += '</div>'; body += r;
    }

    const sel = selectedMsgIds.has(msg.id);
    row.innerHTML = `${sel?'<div class="select-check active"></div>':''}${avHtml}<div class="msg-bubble">${body}</div>`;
    cont.appendChild(row);
  });
}

function scrollToBottom(smooth = false) {
  const c = document.getElementById('messages-container');
  c.scrollTo({ top: c.scrollHeight, behavior: smooth ? 'smooth' : 'instant' });
}

/* ═══════════════════════
   SEND MESSAGE
═══════════════════════ */
async function sendMessage() {
  if (!currentChatId) return;
  const chat    = allChats.find(c => c.id === currentChatId); if (!chat) return;
  const me      = window.currentUser;
  const isAdmin = chat.admins && chat.admins.includes(me.id);
  if (chat.onlyAdminCanMessage && !isAdmin) { showToast('Only admins can send messages here'); return; }
  const ta   = document.getElementById('message-input');
  const text = ta.value.trim(); if (!text) return;
  ta.value = ''; ta.style.height = 'auto'; updateSendBtn();
  await _saveMsg({ type: 'text', text });
}

async function _saveMsg(payload) {
  const me  = window.currentUser;
  const msg = {
    id:       'm_' + Date.now() + '_' + Math.random().toString(36).slice(2,6),
    chatId:   currentChatId,
    senderId: me.id,
    at:       Date.now(),
    ...payload
  };
  await DB.put('messages', msg);
  const chat = allChats.find(c => c.id === currentChatId);
  if (chat) {
    chat.lastMessage   = payload.text || (payload.type==='image'?'📷 Photo':payload.type==='video'?'📹 Video':payload.type==='audio'?'🎤 Voice note':`📎 ${payload.fileName||'File'}`);
    chat.lastMessageAt = msg.at;
    chat.unread        = 0;
    await DB.put('chats', chat);
  }
  await loadMessages(currentChatId);
  applyFilter();
  scrollToBottom(true);
}

/* ═══════════════════════
   EDIT MESSAGE
═══════════════════════ */
let _editingMsgId = null;

function startEditMessage(msgId) {
  _editingMsgId = msgId;
  DB.get('messages', msgId).then(msg => {
    if (!msg || msg.type !== 'text') return;
    const ta = document.getElementById('message-input');
    ta.value = msg.text;
    ta.focus();
    autoResize(ta);
    updateSendBtn();
    document.getElementById('edit-banner').classList.remove('hidden');
    document.getElementById('edit-banner-text').textContent = msg.text.slice(0, 60) + (msg.text.length > 60 ? '…' : '');
  });
  closeCtxMenu();
}

function cancelEdit() {
  _editingMsgId = null;
  document.getElementById('message-input').value = '';
  document.getElementById('edit-banner').classList.add('hidden');
  updateSendBtn();
}

async function sendOrEditMessage() {
  if (_editingMsgId) {
    const ta   = document.getElementById('message-input');
    const text = ta.value.trim();
    if (!text) return;
    const msg = await DB.get('messages', _editingMsgId);
    if (!msg) return;
    msg.text     = text;
    msg.editedAt = Date.now();
    await DB.put('messages', msg);
    const chat = allChats.find(c => c.id === currentChatId);
    if (chat && chat.lastMessageAt === msg.at) { chat.lastMessage = text; await DB.put('chats', chat); }
    cancelEdit();
    await loadMessages(currentChatId);
    applyFilter();
  } else {
    await sendMessage();
  }
}

/* ═══════════════════════
   MULTI SELECT
═══════════════════════ */
function enterSelectMode() {
  inSelectMode = true;
  document.getElementById('select-toolbar').classList.remove('hidden');
  document.getElementById('input-area').style.display = 'none';
  document.getElementById('chat-locked-banner').classList.add('hidden');
  document.getElementById('select-count').textContent = '0 selected';
}

function exitSelectMode() {
  inSelectMode = false;
  selectedMsgIds.clear();
  document.getElementById('select-toolbar').classList.add('hidden');
  const chat = allChats.find(c => c.id === currentChatId);
  if (chat) {
    const me      = window.currentUser;
    const isAdmin = chat.admins && chat.admins.includes(me.id);
    const locked  = chat.onlyAdminCanMessage && !isAdmin;
    document.getElementById('input-area').style.display = locked ? 'none' : '';
    if (locked) document.getElementById('chat-locked-banner').classList.remove('hidden');
  }
  if (currentChatId) loadMessages(currentChatId);
}

function toggleMsgSelect(msgId, row) {
  if (selectedMsgIds.has(msgId)) selectedMsgIds.delete(msgId);
  else                           selectedMsgIds.add(msgId);
  const check = row.querySelector('.select-check');
  if (check) { check.classList.toggle('active', selectedMsgIds.has(msgId)); }
  else {
    const c = document.createElement('div');
    c.className = 'select-check' + (selectedMsgIds.has(msgId) ? ' active' : '');
    row.prepend(c);
  }
  document.getElementById('select-count').textContent = selectedMsgIds.size + ' selected';
}

async function copySelectedMessages() {
  if (!selectedMsgIds.size) { showToast('Select messages first'); return; }
  const msgs = [];
  for (const id of selectedMsgIds) {
    const m = await DB.get('messages', id);
    if (m && !m.deleted && m.type === 'text') {
      const sender = allUsers[m.senderId];
      msgs.push(`[${formatTime(m.at)}] ${sender?.name||'Unknown'}: ${m.text}`);
    }
  }
  msgs.sort();
  await navigator.clipboard.writeText(msgs.join('\n')).catch(() => {});
  showToast('Copied to clipboard');
  exitSelectMode();
}

async function deleteSelectedMessages() {
  if (!selectedMsgIds.size) { showToast('Select messages first'); return; }
  const me = window.currentUser;
  const chat = allChats.find(c => c.id === currentChatId);
  const isAdmin = chat && chat.admins && chat.admins.includes(me.id);
  const forEveryone = isAdmin;
  if (!confirm(`Delete ${selectedMsgIds.size} message(s)${forEveryone?' for everyone':''}?`)) return;
  for (const id of selectedMsgIds) {
    const msg = await DB.get('messages', id);
    if (!msg) continue;
    if (forEveryone || msg.senderId === me.id) {
      msg.deleted = true; msg.text = '';
    } else {
      msg.deletedFor = msg.deletedFor || [];
      if (!msg.deletedFor.includes(me.id)) msg.deletedFor.push(me.id);
    }
    await DB.put('messages', msg);
  }
  exitSelectMode();
  await loadMessages(currentChatId);
}

async function forwardSelectedMessages() {
  if (!selectedMsgIds.size) { showToast('Select messages first'); return; }
  const me   = window.currentUser;
  const msgs = [];
  for (const id of selectedMsgIds) { const m = await DB.get('messages', id); if (m) msgs.push(m); }
  openForwardModal(msgs);
}

async function openForwardModal(msgs) {
  const me  = window.currentUser;
  const el  = document.getElementById('forward-list');
  el.innerHTML = '';
  const targets = allChats.filter(c => c.members.includes(me.id));
  targets.forEach(chat => {
    const d   = getChatDisplay(chat);
    const item = document.createElement('div');
    item.className = 'contact-item';
    item.innerHTML = `<div class="avatar sm" style="background:${d.color}">${d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials||'?')}</div><div class="contact-meta"><div class="contact-name">${escHtml(d.name)}</div><div class="contact-role">${chat.type==='group'?'Group':''}</div></div>`;
    item.onclick = async () => {
      const saved = currentChatId;
      currentChatId = chat.id;
      for (const msg of msgs) {
        if (msg.deleted) continue;
        await _saveMsg({ type: msg.type, text: (msg.text||'')+(msg.type==='text'?'\n_Forwarded_':''), url: msg.url, fileName: msg.fileName, fileSize: msg.fileSize, duration: msg.duration });
      }
      currentChatId = saved;
      closeModalById('forward-modal');
      exitSelectMode();
      showToast(`Forwarded to ${d.name}`);
    };
    el.appendChild(item);
  });
  openModalById('forward-modal');
}

/* ═══════════════════════
   CONTEXT MENU
═══════════════════════ */
function showMsgContextMenu(e, msg, chat, isSent, isAdmin) {
  closeCtxMenu();
  const me     = window.currentUser;
  const items  = [];
  if (!msg.deleted) {
    items.push({ label: '😊  React', action: () => showQuickReact(msg.id, document.querySelector(`.msg-row[data-id="${msg.id}"]`)) });
    if (msg.type === 'text' && !msg.deleted) items.push({ label: '✏️  Edit', action: () => startEditMessage(msg.id), show: isSent });
    items.push({ label: '↪️  Reply / Forward', action: () => { enterSelectMode(); toggleMsgSelect(msg.id, document.querySelector(`.msg-row[data-id="${msg.id}"]`)); } });
    if (msg.type === 'text') items.push({ label: '📋  Copy', action: () => { navigator.clipboard.writeText(msg.text).catch(()=>{}); showToast('Copied'); } });
    items.push({ label: '🗑️  Delete for me', action: () => confirmDeleteMsg(msg.id, false) });
    if (isSent || isAdmin) items.push({ label: '🗑️  Delete for everyone', action: () => confirmDeleteMsg(msg.id, true), danger: true });
  }
  items.push({ label: '☑️  Select',  action: () => { enterSelectMode(); toggleMsgSelect(msg.id, document.querySelector(`.msg-row[data-id="${msg.id}"]`)); } });

  const menu = document.getElementById('ctx-menu');
  menu.innerHTML = items.filter(i => i.show !== false).map((it, i) =>
    `<div class="ctx-item${it.danger?' danger':''}" onclick="ctxAction(${i})">${it.label}</div>`
  ).join('');
  menu._actions = items.filter(i => i.show !== false).map(it => it.action);
  const x = Math.min(e.clientX, window.innerWidth  - 190);
  const y = Math.min(e.clientY, window.innerHeight - 220);
  menu.style.left = x + 'px'; menu.style.top = y + 'px';
  menu.classList.remove('hidden');
}

function ctxAction(i) {
  const m = document.getElementById('ctx-menu');
  if (m._actions && m._actions[i]) m._actions[i]();
  closeCtxMenu();
}
function closeCtxMenu() { document.getElementById('ctx-menu').classList.add('hidden'); }
document.addEventListener('click', e => {
  // Don't close if the click is inside the menu, on a quick-react bar,
  // or on a button that opens the menu (those handle their own toggle)
  if (e.target.closest('#ctx-menu') || e.target.closest('.quick-react-bar') || e.target.closest('[data-opens-menu]')) return;
  closeCtxMenu();
});

/* ═══════════════════════
   QUICK REACTIONS
═══════════════════════ */
let _qrBar = null;
function showQuickReact(msgId, rowEl) {
  removeQuickReact();
  if (!rowEl) return;
  const bar = document.createElement('div');
  bar.className = 'quick-react-bar';
  QUICK_REACTIONS.forEach(em => {
    const b = document.createElement('button');
    b.className   = 'qr-btn'; b.textContent = em;
    b.onclick = () => { toggleReaction(msgId, em); removeQuickReact(); };
    bar.appendChild(b);
  });
  rowEl.appendChild(bar); _qrBar = bar;
  setTimeout(removeQuickReact, 4000);
}
function removeQuickReact() { if (_qrBar) { _qrBar.remove(); _qrBar = null; } }

async function toggleReaction(msgId, emoji) {
  const msg = await DB.get('messages', msgId); if (!msg) return;
  if (!msg.reactions) msg.reactions = {};
  if (!msg.reactions[emoji]) msg.reactions[emoji] = [];
  const me  = window.currentUser;
  const idx = msg.reactions[emoji].indexOf(me.id);
  if (idx > -1) msg.reactions[emoji].splice(idx, 1);
  else          msg.reactions[emoji].push(me.id);
  if (!msg.reactions[emoji].length) delete msg.reactions[emoji];
  await DB.put('messages', msg);
  if (msg.chatId === currentChatId) await loadMessages(currentChatId);
}

function confirmDeleteMsg(msgId, forEveryone) {
  const label = forEveryone ? 'Delete this message for everyone?' : 'Delete this message for yourself?';
  if (!confirm(label)) return;
  deleteMsg(msgId, forEveryone);
}

async function deleteMsg(msgId, forEveryone) {
  const msg = await DB.get('messages', msgId); if (!msg) return;
  if (forEveryone) { msg.deleted = true; msg.text = ''; }
  else { msg.deletedFor = msg.deletedFor || []; if (!msg.deletedFor.includes(window.currentUser.id)) msg.deletedFor.push(window.currentUser.id); }
  await DB.put('messages', msg);
  if (msg.chatId === currentChatId) await loadMessages(currentChatId);
}

/* ═══════════════════════
   MEDIA / FILE — size-limited, in-app only
═══════════════════════ */
const MAX_IMAGE_MB = 5;
const MAX_VIDEO_MB = 25;
const MAX_FILE_MB  = 20;

function attachGallery()  { document.getElementById('gallery-input').click(); }
function attachFile()     { document.getElementById('doc-file-input').click(); }

async function attachCamera() {
  openModalById('camera-modal');
  const video  = document.getElementById('camera-video');
  const errEl  = document.getElementById('camera-error');
  errEl.classList.add('hidden');
  try {
    window._cameraStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    video.srcObject = window._cameraStream;
    await video.play();
  } catch (err) {
    errEl.textContent = 'Camera access denied: ' + err.message;
    errEl.classList.remove('hidden');
  }
}

function closeCameraModal() {
  if (window._cameraStream) { window._cameraStream.getTracks().forEach(t => t.stop()); window._cameraStream = null; }
  document.getElementById('camera-video').srcObject = null;
  closeModalById('camera-modal');
}

async function capturePhoto() {
  const video = document.getElementById('camera-video');
  if (!video.srcObject) { showToast('Camera not ready'); return; }
  const canvas = document.createElement('canvas');
  canvas.width  = video.videoWidth  || 640;
  canvas.height = video.videoHeight || 480;
  canvas.getContext('2d').drawImage(video, 0, 0);
  const url = canvas.toDataURL('image/jpeg', 0.82);
  closeCameraModal(); closeToolbar();
  await _saveMsg({ type: 'image', url, text: '📷 Photo' });
}

async function handleMediaUpload(e) {
  const file = e.target.files[0]; if (!file || !currentChatId) return;
  e.target.value = '';
  const isVideo = file.type.startsWith('video/');
  const limitMB = isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB;
  if (file.size > limitMB * 1048576) { showToast(`File too large. Max ${limitMB}MB for ${isVideo?'videos':'images'}.`); return; }
  showToast('Processing…');
  const reader = new FileReader();
  reader.onload = async ev => {
    await _saveMsg({ type: isVideo ? 'video' : 'image', url: ev.target.result, text: isVideo ? '📹 Video' : '📷 Photo' });
    closeToolbar();
  };
  reader.readAsDataURL(file);
}

async function handleFileUpload(e) {
  const file = e.target.files[0]; if (!file || !currentChatId) return;
  e.target.value = '';
  if (file.size > MAX_FILE_MB * 1048576) { showToast(`File too large. Max ${MAX_FILE_MB}MB.`); return; }
  const reader = new FileReader();
  reader.onload = async ev => {
    await _saveMsg({ type: 'file', url: ev.target.result, fileName: file.name, fileSize: formatFileSize(file.size), text: '📎 ' + file.name });
    closeToolbar();
  };
  reader.readAsDataURL(file);
}

/* In-app media view — no download, no right-click save */
function viewMedia(msgId, type) {
  DB.get('messages', msgId).then(msg => {
    if (!msg) return;
    const o = document.createElement('div');
    o.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.93);z-index:9999;display:flex;align-items:center;justify-content:center;';
    if (type === 'image') {
      o.innerHTML = `<img src="${msg.url}" style="max-width:95vw;max-height:90vh;border-radius:10px;user-select:none;-webkit-user-drag:none;" oncontextmenu="return false" draggable="false"/>`;
    } else {
      o.innerHTML = `<video src="${msg.url}" controls autoplay controlsList="nodownload nofullscreen" style="max-width:95vw;max-height:90vh;border-radius:10px;" oncontextmenu="return false"></video>`;
    }
    const closeB = document.createElement('button');
    closeB.style.cssText = 'position:absolute;top:16px;right:16px;color:white;font-size:26px;background:rgba(0,0,0,.5);border-radius:50%;width:40px;height:40px;display:grid;place-items:center;border:none;cursor:pointer;';
    closeB.textContent = '✕'; closeB.onclick = () => document.body.removeChild(o);
    o.appendChild(closeB);
    o.onclick = ev => { if (ev.target === o) document.body.removeChild(o); };
    document.body.appendChild(o);
  });
}

/* File download — use blob URL so it doesn't expose the data URL in downloads folder name */
function downloadFile(msgId) {
  DB.get('messages', msgId).then(msg => {
    if (!msg || !msg.url) return;
    // Convert data URL to blob — this way the file downloads but the source data isn't visible as a named URL
    fetch(msg.url)
      .then(r => r.blob())
      .then(blob => {
        const url = URL.createObjectURL(blob);
        const a   = document.createElement('a');
        a.href     = url;
        a.download = msg.fileName || 'file';
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      });
  });
}

/* ═══════════════════════
   AUDIO RECORDING
═══════════════════════ */
let _audioRecorder = null, _audioChunks = [], _audioStream = null, _audioTimer = null, _audioSeconds = 0;

async function startAudioRecording() {
  if (_audioRecorder && _audioRecorder.state === 'recording') return;
  try {
    _audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (err) { showToast('Microphone access denied: ' + err.message); return; }
  _audioChunks = []; _audioSeconds = 0;
  const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
  _audioRecorder = new MediaRecorder(_audioStream, { mimeType });
  _audioRecorder.ondataavailable = e => { if (e.data.size > 0) _audioChunks.push(e.data); };
  _audioRecorder.onstop = async () => {
    const blob = new Blob(_audioChunks, { type: _audioRecorder.mimeType || 'audio/webm' });
    _audioChunks = [];
    if (_audioStream) { _audioStream.getTracks().forEach(t => t.stop()); _audioStream = null; }
    const reader = new FileReader();
    reader.onload = async ev => {
      await _saveMsg({ type: 'audio', url: ev.target.result, duration: _audioSeconds, text: '🎤 Voice note (' + formatAudioDur(_audioSeconds) + ')' });
    };
    reader.readAsDataURL(blob);
    hideAudioUI();
  };
  _audioRecorder.start(100);
  showAudioUI();
  _audioTimer = setInterval(() => {
    _audioSeconds++;
    const el = document.getElementById('audio-timer');
    if (el) el.textContent = formatAudioDur(_audioSeconds);
    if (_audioSeconds >= 120) stopAudioRecording();
  }, 1000);
}

function stopAudioRecording() {
  if (_audioTimer) { clearInterval(_audioTimer); _audioTimer = null; }
  if (_audioRecorder && _audioRecorder.state === 'recording') _audioRecorder.stop();
  else { if (_audioStream) { _audioStream.getTracks().forEach(t => t.stop()); _audioStream = null; } hideAudioUI(); }
}

function cancelAudioRecording() {
  if (_audioTimer) { clearInterval(_audioTimer); _audioTimer = null; }
  if (_audioRecorder && _audioRecorder.state === 'recording') {
    _audioRecorder.ondataavailable = null; _audioRecorder.onstop = null; _audioRecorder.stop();
  }
  _audioChunks = [];
  if (_audioStream) { _audioStream.getTracks().forEach(t => t.stop()); _audioStream = null; }
  hideAudioUI();
}

function showAudioUI() { document.getElementById('audio-record-bar').classList.remove('hidden'); document.getElementById('audio-timer').textContent = '0:00'; }
function hideAudioUI() { document.getElementById('audio-record-bar').classList.add('hidden'); }

function renderAudioBubble(msg) {
  const dur = msg.duration || 0;
  const bars = Array.from({ length: 22 }, (_, i) => `<div class="audio-bar" style="height:${6 + Math.abs(Math.sin(i*0.7)*10 + Math.cos(i*1.3)*6)}px"></div>`).join('');
  return `<div class="audio-msg">
    <button class="audio-play-btn" onclick="playAudio(this,'audio_${msg.id}')">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>
    </button>
    <div class="audio-waveform-static">${bars}</div>
    <span class="audio-dur">${formatAudioDur(dur)}</span>
    <audio id="audio_${msg.id}" src="${msg.url}" preload="none" onended="audioEnded('${msg.id}')"></audio>
  </div>`;
}

function playAudio(btn, audioId) {
  const audio = document.getElementById(audioId); if (!audio) return;
  document.querySelectorAll('.audio-msg audio').forEach(a => { if (a !== audio && !a.paused) { a.pause(); a.currentTime = 0; } });
  document.querySelectorAll('.audio-play-btn').forEach(b => { b.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>'; });
  if (audio.paused) {
    audio.play();
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>';
  } else { audio.pause(); }
}
function audioEnded(msgId) {
  const btn = document.querySelector(`[onclick="playAudio(this,'audio_${msgId}')"]`);
  if (btn) btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="5 3 19 12 5 21 5 3"/></svg>';
}

/* ═══════════════════════
   IN-CHAT SEARCH
═══════════════════════ */
function openInChatSearch() {
  document.getElementById('in-chat-search-bar').classList.remove('hidden');
  document.getElementById('in-chat-search-input').focus();
}
function closeInChatSearch() {
  document.getElementById('in-chat-search-bar').classList.add('hidden');
  document.getElementById('in-chat-search-input').value = '';
  document.getElementById('in-chat-search-count').textContent = '';
  document.querySelectorAll('.msg-highlight').forEach(el => el.classList.remove('msg-highlight'));
  searchResults = []; searchIdx = 0;
}
function doInChatSearch(q) {
  document.querySelectorAll('.msg-highlight').forEach(el => el.classList.remove('msg-highlight'));
  searchResults = []; searchIdx = 0;
  if (!q.trim()) { document.getElementById('in-chat-search-count').textContent = ''; return; }
  const lower = q.toLowerCase();
  document.querySelectorAll('#messages-inner .msg-row').forEach(row => {
    const bubble = row.querySelector('.msg-text');
    if (bubble && bubble.textContent.toLowerCase().includes(lower)) searchResults.push(row);
  });
  document.getElementById('in-chat-search-count').textContent = searchResults.length ? `1 / ${searchResults.length}` : 'No results';
  if (searchResults.length) navSearchResult(0, true);
}
function navSearchResult(dir, init = false) {
  if (!searchResults.length) return;
  searchResults.forEach(r => r.classList.remove('msg-highlight'));
  if (!init) searchIdx = (searchIdx + dir + searchResults.length) % searchResults.length;
  searchResults[searchIdx].classList.add('msg-highlight');
  searchResults[searchIdx].scrollIntoView({ behavior: 'smooth', block: 'center' });
  document.getElementById('in-chat-search-count').textContent = `${searchIdx+1} / ${searchResults.length}`;
}

/* ═══════════════════════
   CHAT MENU (three dots)
═══════════════════════ */
function openChatMenu(ev) {
  if (ev) ev.stopPropagation();
  const menuEl = document.getElementById('ctx-menu');
  // Toggle: if already open, close it
  if (!menuEl.classList.contains('hidden')) { closeCtxMenu(); return; }
  const chat    = allChats.find(c => c.id === currentChatId); if (!chat) return;
  const me      = window.currentUser;
  const isAdmin = chat.type === 'group' && chat.admins && chat.admins.includes(me.id);
  const fav     = chat.favouritedBy && chat.favouritedBy.includes(me.id);
  const muted   = chat.mutedBy && chat.mutedBy.includes(me.id);
  const items   = [
    { label: 'ℹ️  Chat Info',         action: openChatInfo },
    { label: '🔍  Search in chat',   action: openInChatSearch },
    { label: fav ? '★  Remove from Favourites' : '☆  Add to Favourites', action: () => toggleFavourite(chat.id) },
    { label: muted ? '🔔  Unmute'    : '🔕  Mute notifications', action: () => toggleMute(chat.id) },
    { label: '☑️  Select messages',  action: () => enterSelectMode() },
    { label: '📌  Mark as unread',    action: () => markUnread(chat.id) },
  ];
  if (chat.type === 'group') {
    if (isAdmin) items.push({ label: '➕  Add Members', action: () => openAddGroupMembers(chat.id) });
    items.push({ label: '🚪  Leave group', action: () => leaveGroup(chat.id), danger: true });
  }
  items.push({ label: '🧹  Clear chat (for me)', action: () => clearChatForMe(chat.id), danger: true });

  const menu = menuEl;
  menu.innerHTML = items.map((it, i) => `<div class="ctx-item${it.danger?' danger':''}" onclick="menuAction(${i})">${it.label}</div>`).join('');
  menu._actions = items.map(it => it.action);
  // Position relative to the button, clamped to viewport
  const btn  = document.querySelector('.chat-header .header-actions .icon-btn:last-child');
  const rect = btn.getBoundingClientRect();
  menu.classList.remove('hidden');
  const mw = menu.offsetWidth || 200;
  let left = rect.right - mw;
  if (left < 8) left = 8;
  menu.style.left  = left + 'px';
  menu.style.right = 'auto';
  menu.style.top   = (rect.bottom + 4) + 'px';
}

async function toggleMute(chatId) {
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  const me   = window.currentUser;
  if (!chat.mutedBy) chat.mutedBy = [];
  const idx = chat.mutedBy.indexOf(me.id);
  if (idx > -1) chat.mutedBy.splice(idx, 1);
  else          chat.mutedBy.push(me.id);
  await DB.put('chats', chat);
  showToast(idx > -1 ? 'Unmuted' : 'Muted 🔕');
}

async function markUnread(chatId) {
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  chat.unread = (chat.unread || 0) || 1;
  if (!chat.unread) chat.unread = 1;
  chat.unread = Math.max(1, chat.unread);
  await DB.put('chats', chat);
  applyFilter();
  showToast('Marked as unread');
}
function menuAction(i) { const m = document.getElementById('ctx-menu'); if (m._actions && m._actions[i]) m._actions[i](); closeCtxMenu(); }

async function toggleFavourite(chatId) {
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  const me   = window.currentUser;
  if (!chat.favouritedBy) chat.favouritedBy = [];
  const idx = chat.favouritedBy.indexOf(me.id);
  if (idx > -1) chat.favouritedBy.splice(idx, 1);
  else          chat.favouritedBy.push(me.id);
  await DB.put('chats', chat);
  applyFilter();
  showToast(idx > -1 ? 'Removed from Favourites' : 'Added to Favourites ★');
}

async function clearChatForMe(chatId) {
  if (!confirm('Clear all messages in this chat? (Only clears for you)')) return;
  const me   = window.currentUser;
  const msgs = await DB.getByIndex('messages', 'chatId', chatId);
  for (const m of msgs) {
    m.deletedFor = m.deletedFor || [];
    if (!m.deletedFor.includes(me.id)) m.deletedFor.push(me.id);
    await DB.put('messages', m);
  }
  await loadMessages(chatId); showToast('Chat cleared');
}

/* ═══════════════════════
   CHAT INFO / GROUP SETTINGS
═══════════════════════ */
function openChatInfo() {
  if (!currentChatId) return;
  const chat    = allChats.find(c => c.id === currentChatId); if (!chat) return;
  const me      = window.currentUser;
  const d       = getChatDisplay(chat);
  const isAdmin = chat.type === 'group' && chat.admins && chat.admins.includes(me.id);

  let html = `<div class="modal-header"><h3>${chat.type==='group'?'Group Info':'Contact Info'}</h3><button class="icon-btn" onclick="closeModalById('chat-info-modal')">✕</button></div>
  <div class="chat-info-header">
    <div class="avatar xl" style="background:${d.color}">${d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials)}</div>
    <div class="chat-name">${escHtml(d.name)}</div>
    <div class="chat-sub">${chat.type==='group'?chat.members.length+' members':'Direct message'}</div>
  </div>`;

  if (chat.type === 'group') {
    if (isAdmin) {
      html += `<div class="section-title">Admin Controls</div>
      <div class="group-settings-row">
        <div><div class="group-settings-label">Only admins can send messages</div><div class="group-settings-sub">Members can still react</div></div>
        <label class="toggle"><input type="checkbox" ${chat.onlyAdminCanMessage?'checked':''} onchange="toggleOnlyAdmin('${chat.id}',this.checked)"/><span class="toggle-slider"></span></label>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-secondary" style="font-size:13px;flex:1" onclick="openAddGroupMembers('${chat.id}')">➕ Add Members</button>
      </div>`;
    }
    html += `<div class="section-title">Members (${chat.members.length})</div>`;
    chat.members.forEach(uid => {
      const u    = allUsers[uid] || { name:'Unknown', initials:'?', color:'#555', designation:'' };
      const name = uid === me.id ? 'You' : u.name;
      const isAdm = chat.admins && chat.admins.includes(uid);
      const canRem = isAdmin && uid !== me.id;
      html += `<div class="group-member-item">
        <div class="avatar sm" style="background:${u.color}">${u.avatar?`<img src="${u.avatar}"/>`:escHtml(u.initials||'?')}</div>
        <div style="flex:1"><div style="font-weight:500;font-size:14px">${escHtml(name)}</div><div style="font-size:12px;color:var(--tm)">${escHtml(u.designation||u.role||'')}</div></div>
        ${isAdm?'<span class="member-tag">Admin</span>':''}
        ${canRem?`<button class="tbl-btn danger" style="margin-left:6px;font-size:11px" onclick="removeGroupMember('${chat.id}','${uid}')">Remove</button>`:''}
      </div>`;
    });
    html += `<button class="btn-primary" style="background:var(--red);margin-top:4px;font-size:14px" onclick="leaveGroup('${chat.id}')">Leave Group</button>`;
  } else {
    const oid = chat.members.find(id => id !== me.id);
    const o   = allUsers[oid] || {};
    html += `<div class="section-title">Details</div>
    <div style="display:flex;flex-direction:column;gap:10px;padding:4px 0">
      <div><div style="font-size:12px;color:var(--t2)">Email</div><div>${escHtml(o.email||'—')}</div></div>
      <div><div style="font-size:12px;color:var(--t2)">Designation</div><div>${escHtml(o.designation||o.role||'—')}</div></div>
      <div><div style="font-size:12px;color:var(--t2)">Department</div><div>${escHtml(o.department||'—')}</div></div>
    </div>`;
  }
  document.getElementById('chat-info-content').innerHTML = html;
  openModalById('chat-info-modal');
}

async function removeGroupMember(chatId, uid) {
  if (!confirm('Remove this member from the group?')) return;
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  const u    = allUsers[uid];
  chat.members = chat.members.filter(id => id !== uid);
  if (chat.admins) chat.admins = chat.admins.filter(id => id !== uid);
  await DB.put('chats', chat);
  await loadChats();
  closeModalById('chat-info-modal'); openChatInfo();
  showToast((u?.name || 'Member') + ' removed');
  await DB.logActivity('Group', `${u?.name||uid} removed from "${chat.name}"`);
}

async function toggleOnlyAdmin(chatId, val) {
  const chat    = allChats.find(c => c.id === chatId); if (!chat) return;
  chat.onlyAdminCanMessage = val;
  await DB.put('chats', chat);
  const me      = window.currentUser;
  const isAdmin = chat.admins && chat.admins.includes(me.id);
  document.getElementById('input-area').style.display = (val && !isAdmin) ? 'none' : '';
  document.getElementById('chat-locked-banner').classList.toggle('hidden', !(val && !isAdmin));
  showToast(val ? 'Only admins can message now' : 'All members can message');
}

async function openAddGroupMembers(chatId) {
  closeModalById('chat-info-modal');
  addGroupSelIDs = new Set();
  const chat = allChats.find(c => c.id === chatId); if (!chat) return;
  const users = await DB.getAll('users');
  const nonMembers = users.filter(u => u.active && !chat.members.includes(u.id));
  if (!nonMembers.length) { showToast('All active employees are already members'); return; }
  renderGroupMemberList('add-group-member-list', nonMembers, addGroupSelIDs, () => updateSelectedChips('add-group-selected', nonMembers, addGroupSelIDs, 'removeFromAddGroup'));
  document.getElementById('add-group-selected').innerHTML = '';
  document.getElementById('add-group-members-modal').dataset.chatId = chatId;
  openModalById('add-group-members-modal');
}
function removeFromAddGroup(uid) { addGroupSelIDs.delete(uid); }

async function confirmAddGroupMembers() {
  if (!addGroupSelIDs.size) { showToast('Select at least one member'); return; }
  const chatId = document.getElementById('add-group-members-modal').dataset.chatId;
  const chat   = allChats.find(c => c.id === chatId); if (!chat) return;
  addGroupSelIDs.forEach(uid => { if (!chat.members.includes(uid)) chat.members.push(uid); });
  await DB.put('chats', chat);
  await loadChats();
  closeModalById('add-group-members-modal');
  openChat(chatId); showToast(addGroupSelIDs.size + ' member(s) added');
}

async function leaveGroup(chatId) {
  if (!confirm('Leave this group?')) return;
  const chat = allChats.find(c => c.id === chatId); const me = window.currentUser;
  if (chat) {
    chat.members = chat.members.filter(id => id !== me.id);
    await DB.put('chats', chat);
    allChats = allChats.filter(c => c.id !== chatId);
    applyFilter();
    closeModalById('chat-info-modal');
    currentChatId = null;
    document.getElementById('chat-view').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    showToast('You left the group');
  }
}

/* ═══════════════════════
   NEW DM (request system)
═══════════════════════ */
async function openNewChat() {
  const me    = window.currentUser;
  const users = await DB.getAll('users');
  const reqs  = await DB.getAll('dmRequests');
  const contacts = users.filter(u => u.id !== me.id && u.active);
  renderContactListModal('contact-list', contacts, async user => {
    const ex = allChats.find(c => c.type === 'dm' && c.members.includes(me.id) && c.members.includes(user.id));
    if (ex) { closeModalById('new-chat-modal'); openChat(ex.id); return; }
    const pending = reqs.find(r => r.fromId === me.id && r.toId === user.id && r.status === 'pending');
    if (pending) { showToast('Request already sent to ' + user.name); return; }
    const req = { id:'req_'+Date.now(), fromId:me.id, toId:user.id, fromName:me.name, fromInitials:me.initials, fromColor:me.color, status:'pending', at:Date.now() };
    await DB.put('dmRequests', req);
    closeModalById('new-chat-modal');
    showToast('Chat request sent to ' + user.name);
    await DB.logActivity('DM', `Chat request: ${me.name} → ${user.name}`);
  }, reqs, me.id);
  openModalById('new-chat-modal');
  document.getElementById('contact-search').value = '';
}

function filterContactList(q) {
  document.querySelectorAll('#contact-list .contact-item').forEach(item => {
    item.style.display = item.querySelector('.contact-name')?.textContent.toLowerCase().includes(q.toLowerCase()) ? '' : 'none';
  });
}

async function openRequestsModal() {
  const me   = window.currentUser;
  const reqs = await DB.getByIndex('dmRequests', 'toId', me.id);
  const cont = document.getElementById('requests-list');
  cont.innerHTML = '';
  const pending = reqs.filter(r => r.status === 'pending');
  if (!pending.length) { cont.innerHTML = '<div style="color:var(--tm);font-size:14px;padding:12px 0">No pending requests</div>'; }
  else pending.forEach(req => {
    const div = document.createElement('div'); div.className = 'request-item';
    div.innerHTML = `<div class="avatar sm" style="background:${req.fromColor}">${escHtml(req.fromInitials||'?')}</div>
      <div style="flex:1"><div style="font-weight:500">${escHtml(req.fromName)}</div><div style="font-size:12px;color:var(--tm)">${formatTime(req.at)}</div></div>
      <button class="tbl-btn success" onclick="acceptRequest('${req.id}')">Accept</button>
      <button class="tbl-btn danger" style="margin-left:6px" onclick="declineRequest('${req.id}')">Decline</button>`;
    cont.appendChild(div);
  });
  openModalById('requests-modal');
}

async function acceptRequest(reqId) {
  const req  = await DB.get('dmRequests', reqId); if (!req) return;
  req.status = 'accepted'; await DB.put('dmRequests', req);
  const me   = window.currentUser;
  const from = allUsers[req.fromId] || await DB.get('users', req.fromId);
  const chat = { id:'dm_'+Date.now(), type:'dm', members:[me.id, req.fromId], name:from?.name||'User', lastMessage:'', lastMessageAt:Date.now(), unread:0, favouritedBy:[] };
  await DB.put('chats', chat); allChats.unshift(chat);
  await loadChats(); closeModalById('requests-modal');
  showToast('Chat accepted!');
  await DB.logActivity('DM', `Request accepted: ${req.fromName} ↔ ${me.name}`);
}

async function declineRequest(reqId) {
  const req = await DB.get('dmRequests', reqId); if (!req) return;
  req.status = 'declined'; await DB.put('dmRequests', req);
  await loadPendingBadge(); openRequestsModal();
}

/* ═══════════════════════
   CREATE GROUP
═══════════════════════ */
async function openCreateGroup() {
  const me = window.currentUser;
  if (!me.isAdmin && !me.canCreateGroup) { showToast('You do not have permission to create groups.'); return; }
  groupSelIDs = new Set();
  const users    = await DB.getAll('users');
  const contacts = users.filter(u => u.id !== me.id && u.active);
  renderGroupMemberList('group-member-list', contacts, groupSelIDs, () => updateSelectedChips('selected-members', contacts, groupSelIDs, 'removeFromGroup'));
  document.getElementById('group-name-input').value = '';
  document.getElementById('selected-members').innerHTML = '';
  openModalById('create-group-modal');
}

function renderGroupMemberList(containerId, users, selSet, onChange) {
  const el = document.getElementById(containerId); el.innerHTML = '';
  users.forEach(user => {
    const item = document.createElement('div');
    item.className = 'contact-item' + (selSet.has(user.id) ? ' selected' : '');
    item.innerHTML = `<div class="avatar sm" style="background:${user.color}">${user.avatar?`<img src="${user.avatar}"/>`:escHtml(user.initials||'?')}</div>
      <div class="contact-meta"><div class="contact-name">${escHtml(user.name)}</div><div class="contact-role">${escHtml(user.designation||user.role||'')}</div></div>
      ${selSet.has(user.id)?'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>':''}`;
    item.onclick = () => { selSet.has(user.id) ? selSet.delete(user.id) : selSet.add(user.id); onChange(); renderGroupMemberList(containerId, users, selSet, onChange); };
    el.appendChild(item);
  });
}

function updateSelectedChips(containerId, users, selSet, removeFn) {
  const el = document.getElementById(containerId); el.innerHTML = '';
  selSet.forEach(uid => {
    const u = users.find(x => x.id === uid); if (!u) return;
    const chip = document.createElement('div'); chip.className = 'selected-chip';
    chip.innerHTML = `<div class="avatar" style="width:22px;height:22px;font-size:10px;background:${u.color}">${escHtml(u.initials||'?')}</div><span>${escHtml(u.name.split(' ')[0])}</span><button onclick="${removeFn}('${uid}')">✕</button>`;
    el.appendChild(chip);
  });
}

function removeFromGroup(uid) {
  groupSelIDs.delete(uid);
  const all = Object.values(allUsers).filter(u => u.id !== window.currentUser.id && u.active);
  renderGroupMemberList('group-member-list', all, groupSelIDs, () => updateSelectedChips('selected-members', all, groupSelIDs, 'removeFromGroup'));
  updateSelectedChips('selected-members', all, groupSelIDs, 'removeFromGroup');
}

async function createGroup() {
  const name = document.getElementById('group-name-input').value.trim();
  if (!name) { showToast('Enter a group name'); return; }
  if (groupSelIDs.size === 0) { showToast('Add at least one member'); return; }
  const me      = window.currentUser;
  const members = [me.id, ...groupSelIDs];
  const chat    = { id:'grp_'+Date.now(), type:'group', name, members, admins:[me.id], color:randomColor(), onlyAdminCanMessage:false, createdAt:Date.now(), lastMessage:me.name+' created the group', lastMessageAt:Date.now(), unread:0, favouritedBy:[] };
  await DB.put('chats', chat); allChats.unshift(chat); applyFilter();
  closeModalById('create-group-modal'); openChat(chat.id);
  showToast(`Group "${name}" created`);
  await DB.logActivity('Group', `"${name}" created by ${me.name}`);
}

/* ═══════════════════════
   HELPERS
═══════════════════════ */
function renderContactListModal(containerId, users, onSelect, reqs = [], myId = '') {
  const el = document.getElementById(containerId); el.innerHTML = '';
  users.forEach(user => {
    const item = document.createElement('div'); item.className = 'contact-item';
    const hasDM  = allChats.find(c => c.type==='dm' && c.members.includes(myId) && c.members.includes(user.id));
    const hasReq = reqs.find(r => r.fromId===myId && r.toId===user.id && r.status==='pending');
    const badge  = hasDM ? '<span style="font-size:11px;color:var(--green);margin-left:auto">● Chat</span>' : hasReq ? '<span style="font-size:11px;color:var(--yellow);margin-left:auto">Pending</span>' : '';
    item.innerHTML = `<div class="avatar sm" style="background:${user.color}">${user.avatar?`<img src="${user.avatar}"/>`:escHtml(user.initials||'?')}</div>
      <div class="contact-meta"><div class="contact-name">${escHtml(user.name)}</div><div class="contact-role">${escHtml(user.designation||user.role||'')}</div></div>${badge}`;
    item.onclick = () => onSelect(user);
    el.appendChild(item);
  });
}

function closeChatMobile() {
  if (window.innerWidth <= 640) {
    document.getElementById('sidebar').classList.remove('hidden-mobile');
    document.getElementById('chat-view').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
  }
}

function formatMsgText(text = '') {
  text = escHtml(text);
  text = text.replace(/(https?:\/\/[^\s]+)/g, '<a href="$1" target="_blank" rel="noopener" style="color:var(--accent)">$1</a>');
  text = text.replace(/\*([^*]+)\*/g, '<strong>$1</strong>');
  text = text.replace(/_([^_]+)_/g,   '<em>$1</em>');
  text = text.replace(/`([^`]+)`/g,   '<code style="font-family:var(--mono);background:rgba(0,0,0,.2);padding:1px 5px;border-radius:4px">$1</code>');
  return text;
}
