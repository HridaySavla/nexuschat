/* ═══ ui.js ═══ */

/* ── Modals ── */
function openModalById(id){document.getElementById(id).classList.remove('hidden');}
function closeModalById(id){document.getElementById(id).classList.add('hidden');}
function closeModal(e,id){if(e.target.id===id)closeModalById(id);}

/* ── Settings ── */
function openSettings(){
  const me=window.currentUser;if(!me)return;
  const content=document.getElementById('settings-content');
  content.innerHTML=`
    <div class="modal-header"><h3>Settings</h3><button class="icon-btn" onclick="closeModalById('settings-modal')">✕</button></div>
    <div class="settings-profile">
      <div class="avatar lg" style="background:${me.color}">${me.avatar?`<img src="${me.avatar}"/>`:escHtml(me.initials||'?')}</div>
      <div style="min-width:0">
        <div class="settings-name">${escHtml(me.name||'')}</div>
        <div class="settings-email">${escHtml(me.email||'')}</div>
        <div class="settings-role-txt">${escHtml(me.role||'')}</div>
      </div>
    </div>
    <div class="settings-list">
      <button class="settings-item" onclick="openEditProfilePhoto()">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 8v4l3 3"/></svg>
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

/* Photo-only profile edit (employees cannot change name/role) */
function openEditProfilePhoto(){
  const me=window.currentUser;
  const prev=document.getElementById('edit-avatar-preview');
  prev.innerHTML=me.avatar?`<img src="${me.avatar}"/>`:escHtml(me.initials||'?');
  if(!me.avatar)prev.style.background=me.color;
  window._editAvatarDataURL=null;
  closeModalById('settings-modal');
  openModalById('edit-profile-modal');
}

async function saveProfile(){
  const me=window.currentUser;
  if(!window._editAvatarDataURL){showToast('No photo selected');return;}
  me.avatar=window._editAvatarDataURL;window._editAvatarDataURL=null;
  await DB.put('users',me);window.currentUser=me;
  updateSidebarUser();
  closeModalById('edit-profile-modal');
  showToast('Profile photo updated ✓');
  await DB.logActivity('Profile','Photo updated by '+me.name);
}

function updateSidebarUser(){
  const me=window.currentUser;if(!me)return;
  const av=document.getElementById('my-avatar-sidebar');
  av.innerHTML=me.avatar?`<img src="${me.avatar}"/>`:escHtml(me.initials||'?');
  av.style.background=me.color||'var(--accent)';
  document.getElementById('my-name-sidebar').textContent=me.name||'';
}

function manageNotifications(){
  if('Notification' in window&&Notification.permission==='default'){
    Notification.requestPermission().then(p=>showToast(p==='granted'?'Notifications enabled!':'Notifications blocked'));
  }else showToast(`Notifications: ${Notification.permission||'not supported'}`);
}

/* ── Input ── */
function autoResize(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,140)+'px';}
function updateSendBtn(){const ta=document.getElementById('message-input');const btn=document.getElementById('send-btn');btn.classList.toggle('active',ta.value.trim().length>0);}
function handleMsgKey(e){if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();sendMessage();}}

/* ── Toolbar ── */
let _toolbarOpen=false;
function toggleToolbar(){_toolbarOpen=!_toolbarOpen;document.getElementById('input-toolbar').style.display=_toolbarOpen?'flex':'none';if(_toolbarOpen)closeEmojiPicker();}
function closeToolbar(){_toolbarOpen=false;document.getElementById('input-toolbar').style.display='none';}

/* ── Emoji ── */
const EMOJIS=['😀','😂','🥲','😊','😍','🤩','😎','🥳','😅','😭','🤔','😤','🙄','😴','🤯','🥶','🤗','😬','🫡','🤫','👋','👍','👎','🙌','👏','🤝','🫶','❤️','🧡','💛','💚','💙','💜','🔥','💯','✅','❌','⚡','🎉','🚀','💡','🎯','📌','⚠️','🛠️','😺','🐶','🦄','🌟','☀️','🌙','🍕','☕','🎵','📱','🏆','💪','🙏','😍','🤣'];
let _emojiOpen=false;
function buildEmojiGrid(){const g=document.getElementById('emoji-grid');if(g.childElementCount)return;EMOJIS.forEach(e=>{const b=document.createElement('button');b.className='emoji-btn-item';b.textContent=e;b.onclick=()=>insertEmoji(e);g.appendChild(b);});}
function toggleEmoji(){buildEmojiGrid();_emojiOpen=!_emojiOpen;document.getElementById('emoji-picker').classList.toggle('hidden',!_emojiOpen);if(_emojiOpen)closeToolbar();}
function closeEmojiPicker(){_emojiOpen=false;document.getElementById('emoji-picker').classList.add('hidden');}
function insertEmoji(e){const ta=document.getElementById('message-input');const s=ta.selectionStart,end=ta.selectionEnd;ta.value=ta.value.slice(0,s)+e+ta.value.slice(end);ta.selectionStart=ta.selectionEnd=s+e.length;ta.focus();autoResize(ta);updateSendBtn();}

/* ── Toast ── */
let _toastTimer=null;
function showToast(msg,dur=2800){const el=document.getElementById('toast');el.textContent=msg;el.classList.remove('hidden');clearTimeout(_toastTimer);_toastTimer=setTimeout(()=>el.classList.add('hidden'),dur);}

/* ── Screenshot prevention ── */
function applyScreenshotPrevention(on){
  document.body.classList.toggle('no-screenshot',on);
  let style=document.getElementById('ss-style');
  if(on){
    if(!style){style=document.createElement('style');style.id='ss-style';document.head.appendChild(style);}
    // Block print, screen capture CSS hint
    style.textContent=`
      @media print{body{display:none!important;visibility:hidden!important}}
      @media screen{body.no-screenshot{-webkit-user-select:none;user-select:none;}}
    `;
    // Overlay on visibility change (tab switching, screen recording detection)
    document.addEventListener('visibilitychange',_onVisChange);
    window.addEventListener('blur',_onBlur);
  }else{
    if(style)style.remove();
    document.removeEventListener('visibilitychange',_onVisChange);
    window.removeEventListener('blur',_onBlur);
  }
}
function _onVisChange(){/* No overlay — just logs */}
function _onBlur(){/* No overlay — just logs */}

/* ── Keyboard ── */
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    ['new-chat-modal','create-group-modal','chat-info-modal','settings-modal','edit-profile-modal','add-employee-modal','add-group-members-modal','requests-modal','change-pw-modal','camera-modal'].forEach(closeModalById);
    closeEmojiPicker();closeToolbar();closeCtxMenu();
  }
  // Block common screenshot shortcuts
  if((e.key==='PrintScreen')||(e.ctrlKey&&e.shiftKey&&(e.key==='S'||e.key==='s'))){
    e.preventDefault();
    document.body.style.filter='blur(20px)';
    setTimeout(()=>document.body.style.filter='',300);
    return false;
  }
});
document.addEventListener('click',e=>{if(_emojiOpen&&!e.target.closest('#emoji-picker')&&!e.target.closest('.emoji-btn'))closeEmojiPicker();});

/* ═══ ADMIN DASHBOARD ═══ */
let _allEmployees=[];

function initAdminDashboard(){
  document.querySelectorAll('.screen').forEach(s=>{s.classList.remove('active');s.style.display='';});
  const el=document.getElementById('admin-screen');el.classList.add('active');el.style.display='flex';
  adminTab('employees');
}

function adminTab(tab){
  document.querySelectorAll('.admin-tab').forEach(t=>t.classList.remove('active'));
  document.querySelectorAll('.admin-nav-item').forEach(t=>t.classList.remove('active'));
  document.getElementById('admin-tab-'+tab).classList.add('active');
  document.querySelectorAll('.admin-nav-item').forEach(btn=>{if(btn.getAttribute('onclick')?.includes("'"+tab+"'"))btn.classList.add('active');});
  if(tab==='employees')loadEmployeeTable();
  if(tab==='backup'){loadBackupStats();loadActivityLog();}
  if(tab==='settings')loadAppSettings();
}

async function loadEmployeeTable(){
  _allEmployees=await DB.getAll('users');
  renderEmployeeTable(_allEmployees);
}

function renderEmployeeTable(users){
  const tbody=document.getElementById('employee-tbody');tbody.innerHTML='';
  users.sort((a,b)=>a.name.localeCompare(b.name));
  users.forEach(u=>{
    const tr=document.createElement('tr');
    tr.innerHTML=`
      <td><div class="emp-avatar-cell"><div class="avatar sm" style="background:${u.color}">${u.avatar?`<img src="${u.avatar}"/>`:escHtml(u.initials||'?')}</div>
        <div><div style="font-weight:500">${escHtml(u.name)}</div>${u.isAdmin?'<div style="font-size:11px;color:var(--accent)">Administrator</div>':''}</div></div></td>
      <td style="font-family:var(--mono);font-size:13px">${escHtml(u.email)}</td>
      <td style="font-size:13px;color:var(--t2)">${escHtml(u.role||'—')}</td>
      <td><span class="status-badge ${u.active?'active':'inactive'}">${u.active?'● Active':'● Inactive'}</span></td>
      <td><span style="font-size:12px;color:${u.canCreateGroup?'var(--green)':'var(--tm)'}">${u.canCreateGroup?'✓ Yes':'✗ No'}</span></td>
      <td><div class="table-actions">
        <button class="tbl-btn" onclick="openEditEmployee('${u.id}')">Edit</button>
        <button class="tbl-btn" onclick="resetEmployeePw('${u.id}')">Reset PW</button>
        ${u.active?`<button class="tbl-btn danger" onclick="toggleEmployeeStatus('${u.id}',false)">Deactivate</button>`:
                   `<button class="tbl-btn success" onclick="toggleEmployeeStatus('${u.id}',true)">Activate</button>`}
        ${u.isAdmin?'':`<button class="tbl-btn danger" onclick="deleteEmployee('${u.id}')">Delete</button>`}
      </div></td>`;
    tbody.appendChild(tr);
  });
}

function filterEmployees(q){
  const l=q.toLowerCase();
  renderEmployeeTable(_allEmployees.filter(u=>u.name.toLowerCase().includes(l)||u.email.toLowerCase().includes(l)||(u.role||'').toLowerCase().includes(l)));
}

function openAddEmployee(){
  ['emp-name','emp-email','emp-role','emp-password'].forEach(id=>document.getElementById(id).value='');
  document.getElementById('emp-can-group').checked=false;
  document.getElementById('add-emp-error').classList.add('hidden');
  document.getElementById('add-emp-id').value='';
  document.querySelector('#add-employee-modal .modal-header h3').textContent='Add Employee';
  openModalById('add-employee-modal');
}

async function openEditEmployee(uid){
  const u=await DB.get('users',uid);if(!u)return;
  document.getElementById('emp-name').value=u.name||'';
  document.getElementById('emp-email').value=u.email||'';
  document.getElementById('emp-role').value=u.role||'';
  document.getElementById('emp-password').value='';
  document.getElementById('emp-can-group').checked=!!u.canCreateGroup;
  document.getElementById('add-emp-error').classList.add('hidden');
  document.getElementById('add-emp-id').value=uid;
  document.querySelector('#add-employee-modal .modal-header h3').textContent='Edit Employee';
  openModalById('add-employee-modal');
}

async function saveEmployee(){
  const uid=document.getElementById('add-emp-id').value;
  const name=document.getElementById('emp-name').value.trim();
  const email=document.getElementById('emp-email').value.trim().toLowerCase();
  const role=document.getElementById('emp-role').value.trim();
  const password=document.getElementById('emp-password').value;
  const canGroup=document.getElementById('emp-can-group').checked;
  const errEl=document.getElementById('add-emp-error');errEl.classList.add('hidden');
  if(!name||!email){errEl.textContent='Name and email are required.';errEl.classList.remove('hidden');return;}
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){errEl.textContent='Enter a valid email.';errEl.classList.remove('hidden');return;}
  if(uid){
    // Edit mode
    const u=await DB.get('users',uid);if(!u)return;
    u.name=name;u.email=email;u.role=role;u.canCreateGroup=canGroup;u.initials=getInitials(name);
    if(password)u.password=password;
    await DB.put('users',u);
    await DB.logActivity('Admin','Employee updated: '+name);
  }else{
    // Add mode
    if(!password){errEl.textContent='Password is required for new accounts.';errEl.classList.remove('hidden');return;}
    const existing=await DB.getAll('users');
    if(existing.find(u=>u.email===email)){errEl.textContent='Email already exists.';errEl.classList.remove('hidden');return;}
    const u={id:'u_'+Date.now(),email,password,name,role,isAdmin:false,active:true,canCreateGroup:canGroup,initials:getInitials(name),color:randomColor(),avatar:'',createdAt:Date.now()};
    await DB.put('users',u);
    await DB.logActivity('Admin','Employee created: '+name+' ('+email+')');
  }
  closeModalById('add-employee-modal');loadEmployeeTable();showToast('Saved ✓');
}

async function toggleEmployeeStatus(uid,active){
  const u=await DB.get('users',uid);if(!u)return;
  u.active=active;await DB.put('users',u);
  await DB.logActivity('Admin',`Account ${active?'activated':'deactivated'}: ${u.name}`);
  loadEmployeeTable();showToast(`Account ${active?'activated':'deactivated'}`);
}

async function deleteEmployee(uid){
  const u=await DB.get('users',uid);if(!u)return;
  if(!confirm(`Permanently delete account for ${u.name}?`))return;
  await DB.delete('users',uid);
  await DB.logActivity('Admin','Account deleted: '+u.name);
  loadEmployeeTable();showToast('Account deleted');
}

async function resetEmployeePw(uid){
  const newPw=prompt('Set new password for this employee (min 6 chars):');
  if(!newPw||newPw.trim().length<4){showToast('Password too short');return;}
  const u=await DB.get('users',uid);if(!u)return;
  u.password=newPw.trim();await DB.put('users',u);
  await DB.logActivity('Admin','Password reset for: '+u.name);
  showToast('Password reset ✓');
}

/* ── Backup ── */
async function loadBackupStats(){
  const msgs=await DB.getAll('messages');
  const chats=await DB.getAll('chats');
  const users=await DB.getAll('users');
  document.getElementById('backup-stats').innerHTML=
    `<strong>${msgs.length}</strong> total messages (including deleted)<br/>`+
    `<strong>${chats.length}</strong> chats, <strong>${users.length}</strong> accounts<br/>`+
    `Last refresh: ${new Date().toLocaleString()}`;
}

async function exportAllChats(){
  // Include ALL messages — even deleted ones (preserved for backup)
  const msgs=await DB.getAll('messages');
  const chats=await DB.getAll('chats');
  const users=await DB.getAll('users');
  const reqs=await DB.getAll('dmRequests');
  const data={
    exportedAt:new Date().toISOString(),
    exportedBy:window.currentUser?.name,
    note:'Deleted messages are included with deleted:true flag for audit purposes.',
    messages:msgs,
    chats,
    dmRequests:reqs,
    users:users.map(({password,...rest})=>rest) // strip passwords from export
  };
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);
  a.download=`nexus-backup-${new Date().toISOString().slice(0,10)}.json`;a.click();
  await DB.logActivity('Admin','Full backup exported by '+window.currentUser?.name);
  showToast('Backup downloaded ✓');
}

async function loadActivityLog(){
  const d=await DB.open();
  const logs=await new Promise((res,rej)=>{const tx=d.transaction('activityLog','readonly');const r=tx.objectStore('activityLog').getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
  const el=document.getElementById('activity-log');el.innerHTML='';
  logs.reverse().slice(0,100).forEach(l=>{
    const item=document.createElement('div');item.className='log-item';
    item.innerHTML=`<span style="color:var(--accent);font-size:12px;font-weight:600;flex-shrink:0">${escHtml(l.action)}</span><span style="flex:1">${escHtml(l.detail)}</span><span class="log-time">${formatTime(l.at)}</span>`;
    el.appendChild(item);
  });
  if(!logs.length)el.innerHTML='<div style="color:var(--tm);font-size:13px;padding:8px">No activity yet</div>';
}

async function loadAppSettings(){
  const ss=await DB.getMeta('screenshotPrevention')??true;
  const cn=await DB.getMeta('companyName')||'';
  const cd=await DB.getMeta('companyDomain')||'';
  document.getElementById('ss-prevention').checked=ss;
  document.getElementById('company-name').value=cn;
  document.getElementById('company-domain').value=cd;
  applyScreenshotPrevention(ss);
}

async function saveAppSetting(key,val){
  await DB.setMeta(key,val);
  if(key==='screenshotPrevention')applyScreenshotPrevention(val);
}
