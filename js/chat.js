/* ═══ chat.js ═══ */
let currentChatId=null,allChats=[],allUsers={},groupSelIDs=new Set(),addGroupSelIDs=new Set();
let searchResults=[],searchIdx=0;

/* ══ Load chats ══ */
async function loadChats(){
  const me=window.currentUser;
  allChats=await DB.getAll('chats');
  const users=await DB.getAll('users');
  users.forEach(u=>{allUsers[u.id]=u;});
  allChats=allChats.filter(c=>c.members&&c.members.includes(me.id));
  allChats.sort((a,b)=>(b.lastMessageAt||0)-(a.lastMessageAt||0));
  renderChatList(allChats);
  await loadPendingRequests();
}

async function loadPendingRequests(){
  const me=window.currentUser;
  const reqs=await DB.getByIndex('dmRequests','toId',me.id);
  const pending=reqs.filter(r=>r.status==='pending');
  const badge=document.getElementById('requests-badge');
  if(badge)badge.textContent=pending.length||'';
  badge&&badge.classList.toggle('hidden',!pending.length);
}

function renderChatList(chats){
  const el=document.getElementById('chat-list');el.innerHTML='';
  if(!chats.length){el.innerHTML='<div style="padding:20px;text-align:center;color:var(--tm);font-size:14px">No chats yet.<br/>Start a new conversation.</div>';return;}
  chats.forEach(c=>el.appendChild(buildChatItem(c)));
}

function buildChatItem(chat){
  const div=document.createElement('div');
  div.className='chat-item'+(chat.id===currentChatId?' active':'');
  div.dataset.id=chat.id;div.onclick=()=>openChat(chat.id);
  const d=getChatDisplay(chat);
  div.innerHTML=`<div class="avatar sm" style="background:${d.color}">${d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials||'?')}</div>
    <div class="chat-item-info">
      <div class="chat-item-top"><span class="chat-item-name">${escHtml(d.name)}</span><span class="chat-item-time">${formatTime(chat.lastMessageAt)}</span></div>
      <div class="chat-item-bottom"><span class="chat-item-preview">${escHtml(chat.lastMessage||'')}</span>${chat.unread>0?`<div class="unread-badge">${chat.unread}</div>`:''}</div>
    </div>`;
  return div;
}

function getChatDisplay(chat){
  const me=window.currentUser;
  if(chat.type==='dm'){
    const oid=chat.members.find(id=>id!==me.id);
    const o=allUsers[oid];
    if(o)return{name:o.name,initials:o.initials,color:o.color||'#555',avatar:o.avatar||''};
  }
  return{name:chat.name||'Unnamed',initials:(chat.name||'?').split(' ').map(w=>w[0]).join('').slice(0,2).toUpperCase(),color:chat.color||'#6366f1',avatar:''};
}

/* ══ Open chat ══ */
async function openChat(chatId){
  currentChatId=chatId;window.currentChatId=chatId;
  document.querySelectorAll('.chat-item').forEach(el=>el.classList.toggle('active',el.dataset.id===chatId));
  const chat=allChats.find(c=>c.id===chatId);if(!chat)return;
  chat.unread=0;await DB.put('chats',chat);
  await loadChats();
  document.getElementById('empty-state').classList.add('hidden');
  document.getElementById('chat-view').classList.remove('hidden');
  closeInChatSearch();
  const d=getChatDisplay(chat);
  const av=document.getElementById('chat-avatar');
  av.innerHTML=d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials);
  av.style.background=d.color;
  document.getElementById('chat-header-name').textContent=d.name;
  const me=window.currentUser;
  const isAdmin=chat.type==='group'&&chat.admins&&chat.admins.includes(me.id);
  if(chat.type==='group'){
    document.getElementById('chat-header-sub').textContent=chat.members.length+' members';
  }else{
    const oid=chat.members.find(id=>id!==me.id);
    const o=allUsers[oid];
    document.getElementById('chat-header-sub').textContent=o?(o.role||'Employee'):'';
  }
  const locked=chat.onlyAdminCanMessage&&!isAdmin;
  document.getElementById('input-area').style.display=locked?'none':'';
  document.getElementById('chat-locked-banner').classList.toggle('hidden',!locked);
  // Show reaction bar even when locked
  if(locked){
    document.getElementById('chat-locked-banner').classList.remove('hidden');
  }
  if(window.innerWidth<=640)document.getElementById('sidebar').classList.add('hidden-mobile');
  await loadMessages(chatId);
}

/* ══ Messages ══ */
async function loadMessages(chatId){
  let msgs=await DB.getByIndex('messages','chatId',chatId);
  // Show all msgs including deleted (for "deleted" tombstone), but hide deletedFor-me
  msgs=msgs.filter(m=>!m.deletedFor||!m.deletedFor.includes(window.currentUser.id));
  msgs.sort((a,b)=>a.at-b.at);
  renderMessages(msgs);
  scrollToBottom();
}

const QUICK_REACTIONS=['👍','❤️','😂','😮','😢','🔥','👏','🎉'];

function renderMessages(msgs){
  const cont=document.getElementById('messages-inner');cont.innerHTML='';
  let lastDate=null;
  msgs.forEach((msg,i)=>{
    const me=window.currentUser;
    const isSent=msg.senderId===me.id;
    const sender=allUsers[msg.senderId]||{name:'Unknown',initials:'?',color:'#555'};
    const chat=allChats.find(c=>c.id===msg.chatId);
    const isGroup=chat&&chat.type==='group';
    const isAdmin=chat&&chat.admins&&chat.admins.includes(me.id);
    const d=formatDate(msg.at);
    if(d!==lastDate){const div=document.createElement('div');div.className='date-divider';div.innerHTML=`<span>${d}</span>`;cont.appendChild(div);lastDate=d;}
    const prev=msgs[i-1];
    const grouped=prev&&prev.senderId===msg.senderId&&(msg.at-prev.at)<120000;
    const row=document.createElement('div');
    row.className=`msg-row ${isSent?'sent':'recv'} ${grouped?'grouped':''}`;
    row.dataset.id=msg.id;
    // Long-press / right-click for context menu
    row.oncontextmenu=e=>{e.preventDefault();showMsgContextMenu(e,msg,chat,isSent,isAdmin);};
    // Double-tap for quick react on mobile
    let _lastTap=0;
    row.addEventListener('touchend',()=>{const now=Date.now();if(now-_lastTap<350){showQuickReact(msg.id,row);}  _lastTap=now;});

    let avHtml='';
    if(!isSent&&!grouped)avHtml=`<div class="msg-avatar" style="background:${sender.color}">${sender.avatar?`<img src="${sender.avatar}"/>`:escHtml(sender.initials||'?')}</div>`;
    else if(!isSent&&grouped)avHtml=`<div class="msg-avatar" style="visibility:hidden"></div>`;

    let body='';
    if(!isSent&&isGroup&&!grouped)body+=`<div class="msg-sender">${escHtml(sender.name)}</div>`;
    if(msg.deleted){
      body+=`<div class="msg-text msg-deleted">🚫 This message was deleted</div>`;
    }else if(msg.type==='image'){
      body+=`<div class="msg-image"><img src="${msg.url}" loading="lazy" onclick="viewMedia('${msg.url}','image')"/></div>`;
    }else if(msg.type==='video'){
      body+=`<div class="msg-image"><video src="${msg.url}" controls></video></div>`;
    }else if(msg.type==='file'){
      body+=`<a class="msg-file" href="${msg.url}" download="${escHtml(msg.fileName)}" target="_blank">
        <svg class="file-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
        <div><div class="file-name">${escHtml(msg.fileName)}</div><div class="file-size">${msg.fileSize||''}</div></div></a>`;
    }else{
      body+=`<div class="msg-text">${formatMsgText(msg.text)}</div>`;
    }
    const statusIcon=isSent?`<span class="msg-status read"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M20 6L9 17l-5-5"/></svg></span>`:'';
    body+=`<div class="msg-footer"><span class="msg-time">${formatTime(msg.at)}</span>${statusIcon}</div>`;
    if(msg.reactions&&Object.keys(msg.reactions).length){
      let r='<div class="msg-reactions">';
      for(const[em,us]of Object.entries(msg.reactions)){
        const iMine=us.includes(me.id);
        r+=`<button class="reaction-pill${iMine?' mine':''}" onclick="toggleReaction('${msg.id}','${em}')">${em} ${us.length}</button>`;
      }
      r+='</div>';body+=r;
    }
    row.innerHTML=avHtml+`<div class="msg-bubble">${body}</div>`;
    cont.appendChild(row);
  });
}

function scrollToBottom(smooth=false){const c=document.getElementById('messages-container');c.scrollTo({top:c.scrollHeight,behavior:smooth?'smooth':'instant'});}

/* ══ Send message ══ */
async function sendMessage(){
  if(!currentChatId)return;
  const chat=allChats.find(c=>c.id===currentChatId);if(!chat)return;
  const me=window.currentUser;
  const isAdmin=chat.admins&&chat.admins.includes(me.id);
  if(chat.onlyAdminCanMessage&&!isAdmin){showToast('Only admins can send messages in this group');return;}
  const ta=document.getElementById('message-input');
  const text=ta.value.trim();if(!text)return;
  ta.value='';ta.style.height='auto';updateSendBtn();
  await _saveMsg({type:'text',text});
}

async function _saveMsg(payload){
  const me=window.currentUser;
  const msg={id:'m_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),chatId:currentChatId,senderId:me.id,at:Date.now(),...payload};
  await DB.put('messages',msg);
  const chat=allChats.find(c=>c.id===currentChatId);
  if(chat){
    chat.lastMessage=payload.text||(payload.type==='image'?'📷 Photo':payload.type==='video'?'📹 Video':`📎 ${payload.fileName||'File'}`);
    chat.lastMessageAt=msg.at;chat.unread=0;
    await DB.put('chats',chat);
  }
  await loadMessages(currentChatId);await loadChats();scrollToBottom(true);
  // NO simulated replies
}

/* ══ Camera — real camera capture ══ */
let _cameraStream=null;

async function attachCamera(){
  // Open camera modal
  openModalById('camera-modal');
  const video=document.getElementById('camera-video');
  const errEl=document.getElementById('camera-error');
  errEl.classList.add('hidden');
  try{
    _cameraStream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false});
    video.srcObject=_cameraStream;
    await video.play();
  }catch(err){
    errEl.textContent='Camera access denied or unavailable: '+err.message;
    errEl.classList.remove('hidden');
  }
}

function closeCameraModal(){
  if(_cameraStream){_cameraStream.getTracks().forEach(t=>t.stop());_cameraStream=null;}
  const video=document.getElementById('camera-video');
  video.srcObject=null;
  closeModalById('camera-modal');
}

async function capturePhoto(){
  const video=document.getElementById('camera-video');
  if(!video.srcObject){showToast('Camera not ready');return;}
  const canvas=document.createElement('canvas');
  canvas.width=video.videoWidth||640;canvas.height=video.videoHeight||480;
  canvas.getContext('2d').drawImage(video,0,0);
  const dataURL=canvas.toDataURL('image/jpeg',0.85);
  closeCameraModal();
  closeToolbar();
  await _saveMsg({type:'image',url:dataURL,text:'📷 Photo'});
}

async function captureVideo(){
  // For video, fall back to file input with capture attribute since MediaRecorder is complex
  closeCameraModal();
  const inp=document.getElementById('video-capture-input');
  inp.click();
}

function attachGallery(){document.getElementById('gallery-input').click();}
function attachFile(){document.getElementById('doc-file-input').click();}

async function handleMediaUpload(e){
  const file=e.target.files[0];if(!file||!currentChatId)return;e.target.value='';
  const isVideo=file.type.startsWith('video/');
  showToast('Processing…');
  const reader=new FileReader();
  reader.onload=async ev=>{await _saveMsg({type:isVideo?'video':'image',url:ev.target.result,text:isVideo?'📹 Video':'📷 Photo'});closeToolbar();};
  reader.readAsDataURL(file);
}

async function handleFileUpload(e){
  const file=e.target.files[0];if(!file||!currentChatId)return;e.target.value='';
  const reader=new FileReader();
  reader.onload=async ev=>{await _saveMsg({type:'file',url:ev.target.result,fileName:file.name,fileSize:formatFileSize(file.size),text:'📎 '+file.name});closeToolbar();};
  reader.readAsDataURL(file);
}

/* ══ Context menu ══ */
function showMsgContextMenu(e,msg,chat,isSent,isAdmin){
  closeCtxMenu();
  const me=window.currentUser;
  const locked=chat&&chat.onlyAdminCanMessage&&!isAdmin;
  const items=[];
  // Reactions always available (even in locked groups)
  if(!msg.deleted){
    items.push({label:'React…',action:()=>showQuickReact(msg.id,document.querySelector(`.msg-row[data-id="${msg.id}"]`))});
    if(isSent)items.push({label:'Delete for me',action:()=>deleteMsg(msg.id,false)});
    if(isSent||isAdmin)items.push({label:'Delete for everyone',action:()=>deleteMsg(msg.id,true),danger:true});
  }
  if(!items.length)return;
  const menu=document.getElementById('ctx-menu');
  menu.innerHTML=items.map((it,i)=>`<div class="ctx-item${it.danger?' danger':''}" onclick="ctxAction(${i})">${it.label}</div>`).join('');
  menu._actions=items.map(it=>it.action);
  menu.style.left=Math.min(e.clientX,window.innerWidth-180)+'px';
  menu.style.top=Math.min(e.clientY,window.innerHeight-160)+'px';
  menu.classList.remove('hidden');
}
function ctxAction(i){const m=document.getElementById('ctx-menu');if(m._actions&&m._actions[i])m._actions[i]();closeCtxMenu();}
function closeCtxMenu(){document.getElementById('ctx-menu').classList.add('hidden');}
document.addEventListener('click',e=>{if(!e.target.closest('#ctx-menu')&&!e.target.closest('.quick-react-bar'))closeCtxMenu();});

/* ══ Quick reaction bar ══ */
let _qrBar=null;
function showQuickReact(msgId,rowEl){
  removeQuickReact();
  const bar=document.createElement('div');
  bar.className='quick-react-bar';
  QUICK_REACTIONS.forEach(em=>{
    const b=document.createElement('button');b.className='qr-btn';b.textContent=em;
    b.onclick=()=>{toggleReaction(msgId,em);removeQuickReact();};
    bar.appendChild(b);
  });
  rowEl.appendChild(bar);
  _qrBar=bar;
  setTimeout(()=>removeQuickReact(),4000);
}
function removeQuickReact(){if(_qrBar){_qrBar.remove();_qrBar=null;}}

async function toggleReaction(msgId,emoji){
  const msg=await DB.get('messages',msgId);if(!msg)return;
  if(!msg.reactions)msg.reactions={};
  if(!msg.reactions[emoji])msg.reactions[emoji]=[];
  const me=window.currentUser;
  const idx=msg.reactions[emoji].indexOf(me.id);
  if(idx>-1)msg.reactions[emoji].splice(idx,1);
  else msg.reactions[emoji].push(me.id);
  if(!msg.reactions[emoji].length)delete msg.reactions[emoji];
  await DB.put('messages',msg);
  if(msg.chatId===currentChatId){await loadMessages(currentChatId);}
}

async function deleteMsg(msgId,forEveryone){
  const msg=await DB.get('messages',msgId);if(!msg)return;
  if(forEveryone){msg.deleted=true;msg.text='';} // preserve for backup, just mark deleted
  else{msg.deletedFor=msg.deletedFor||[];if(!msg.deletedFor.includes(window.currentUser.id))msg.deletedFor.push(window.currentUser.id);}
  await DB.put('messages',msg);
  if(msg.chatId===currentChatId){await loadMessages(currentChatId);}
}

/* ══ In-chat search ══ */
function openInChatSearch(){document.getElementById('in-chat-search-bar').classList.remove('hidden');document.getElementById('in-chat-search-input').focus();}
function closeInChatSearch(){
  document.getElementById('in-chat-search-bar').classList.add('hidden');
  document.getElementById('in-chat-search-input').value='';
  document.getElementById('in-chat-search-count').textContent='';
  document.querySelectorAll('.msg-highlight').forEach(el=>el.classList.remove('msg-highlight'));
  searchResults=[];searchIdx=0;
}
function doInChatSearch(q){
  document.querySelectorAll('.msg-highlight').forEach(el=>el.classList.remove('msg-highlight'));
  searchResults=[];searchIdx=0;
  if(!q.trim()){document.getElementById('in-chat-search-count').textContent='';return;}
  const lower=q.toLowerCase();
  document.querySelectorAll('#messages-inner .msg-row').forEach(row=>{
    const bubble=row.querySelector('.msg-text');
    if(bubble&&bubble.textContent.toLowerCase().includes(lower))searchResults.push(row);
  });
  document.getElementById('in-chat-search-count').textContent=searchResults.length?`1 / ${searchResults.length}`:'No results';
  if(searchResults.length)navSearchResult(0,true);
}
function navSearchResult(dir,init=false){
  if(!searchResults.length)return;
  searchResults.forEach(r=>r.classList.remove('msg-highlight'));
  if(!init)searchIdx=(searchIdx+dir+searchResults.length)%searchResults.length;
  searchResults[searchIdx].classList.add('msg-highlight');
  searchResults[searchIdx].scrollIntoView({behavior:'smooth',block:'center'});
  document.getElementById('in-chat-search-count').textContent=`${searchIdx+1} / ${searchResults.length}`;
}

/* ══ DM Request system ══ */
async function openNewChat(){
  const me=window.currentUser;
  const users=await DB.getAll('users');
  const contacts=users.filter(u=>u.id!==me.id&&u.active);
  // Mark which ones already have a chat or pending request
  const reqs=await DB.getAll('dmRequests');
  renderContactListModal('contact-list',contacts,async(user)=>{
    // Check if DM already exists
    const ex=allChats.find(c=>c.type==='dm'&&c.members.includes(me.id)&&c.members.includes(user.id));
    if(ex){closeModalById('new-chat-modal');openChat(ex.id);return;}
    // Check if request already sent
    const existReq=reqs.find(r=>r.fromId===me.id&&r.toId===user.id&&r.status==='pending');
    if(existReq){showToast('Request already sent to '+user.name);return;}
    // Send request
    await sendDMRequest(me,user);
    closeModalById('new-chat-modal');
    showToast(`Chat request sent to ${user.name}`);
  },reqs,me.id);
  openModalById('new-chat-modal');
  document.getElementById('contact-search').value='';
}

async function sendDMRequest(from,to){
  const req={id:'req_'+Date.now(),fromId:from.id,toId:to.id,fromName:from.name,fromInitials:from.initials,fromColor:from.color,status:'pending',at:Date.now()};
  await DB.put('dmRequests',req);
  await DB.logActivity('DM','Chat request from '+from.name+' to '+to.name);
  await loadPendingRequests();
}

async function openRequestsModal(){
  const me=window.currentUser;
  const reqs=await DB.getByIndex('dmRequests','toId',me.id);
  const pending=reqs.filter(r=>r.status==='pending');
  const cont=document.getElementById('requests-list');
  cont.innerHTML='';
  if(!pending.length){cont.innerHTML='<div style="color:var(--tm);font-size:14px;padding:12px 0">No pending requests</div>';
  }else{
    pending.forEach(req=>{
      const div=document.createElement('div');div.className='request-item';
      div.innerHTML=`<div class="avatar sm" style="background:${req.fromColor}">${escHtml(req.fromInitials||'?')}</div>
        <div style="flex:1"><div style="font-weight:500">${escHtml(req.fromName)}</div><div style="font-size:12px;color:var(--tm)">${formatTime(req.at)}</div></div>
        <button class="tbl-btn success" onclick="acceptRequest('${req.id}')">Accept</button>
        <button class="tbl-btn danger" style="margin-left:6px" onclick="declineRequest('${req.id}')">Decline</button>`;
      cont.appendChild(div);
    });
  }
  openModalById('requests-modal');
}

async function acceptRequest(reqId){
  const req=await DB.get('dmRequests',reqId);if(!req)return;
  req.status='accepted';await DB.put('dmRequests',req);
  // Create DM chat
  const fromUser=allUsers[req.fromId]||(await DB.get('users',req.fromId));
  const me=window.currentUser;
  const chat={id:'dm_'+Date.now(),type:'dm',members:[me.id,req.fromId],name:fromUser?.name||'User',lastMessage:'',lastMessageAt:Date.now(),unread:0};
  await DB.put('chats',chat);allChats.unshift(chat);
  await loadChats();
  closeModalById('requests-modal');
  showToast('Chat accepted! You can now message each other.');
  await DB.logActivity('DM','Chat request accepted: '+req.fromName+' → '+me.name);
}

async function declineRequest(reqId){
  const req=await DB.get('dmRequests',reqId);if(!req)return;
  req.status='declined';await DB.put('dmRequests',req);
  await loadPendingRequests();
  openRequestsModal(); // refresh
  showToast('Request declined');
}

function renderContactListModal(containerId,users,onSelect,reqs=[],myId=''){
  const el=document.getElementById(containerId);el.innerHTML='';
  users.forEach(user=>{
    const item=document.createElement('div');item.className='contact-item';
    const hasDM=allChats.find(c=>c.type==='dm'&&c.members.includes(myId)&&c.members.includes(user.id));
    const pendingReq=reqs.find(r=>r.fromId===myId&&r.toId===user.id&&r.status==='pending');
    const badge=hasDM?'<span style="font-size:11px;color:var(--green);margin-left:auto">● Chat</span>':
                 pendingReq?'<span style="font-size:11px;color:var(--yellow);margin-left:auto">Pending</span>':'';
    item.innerHTML=`<div class="avatar sm" style="background:${user.color}">${user.avatar?`<img src="${user.avatar}"/>`:escHtml(user.initials||'?')}</div>
      <div class="contact-meta"><div class="contact-name">${escHtml(user.name)}</div><div class="contact-role">${escHtml(user.role||'')}</div></div>${badge}`;
    item.onclick=()=>onSelect(user);
    el.appendChild(item);
  });
}

function filterContactList(q){
  document.querySelectorAll('#contact-list .contact-item').forEach(item=>{
    const name=item.querySelector('.contact-name')?.textContent.toLowerCase()||'';
    item.style.display=name.includes(q.toLowerCase())?'':'none';
  });
}

/* ══ Create Group ══ */
async function openCreateGroup(){
  const me=window.currentUser;
  if(!me.isAdmin&&!me.canCreateGroup){
    showToast('You do not have permission to create groups. Contact your administrator.');
    return;
  }
  groupSelIDs=new Set();
  const users=await DB.getAll('users');
  const contacts=users.filter(u=>u.id!==me.id&&u.active);
  renderGroupMemberList('group-member-list',contacts,groupSelIDs,()=>updateSelectedChips('selected-members',contacts,groupSelIDs,'removeFromGroup'));
  document.getElementById('group-name-input').value='';
  document.getElementById('selected-members').innerHTML='';
  openModalById('create-group-modal');
}

function renderGroupMemberList(containerId,users,selSet,onChange){
  const el=document.getElementById(containerId);el.innerHTML='';
  users.forEach(user=>{
    const item=document.createElement('div');
    item.className='contact-item'+(selSet.has(user.id)?' selected':'');item.dataset.uid=user.id;
    item.innerHTML=`<div class="avatar sm" style="background:${user.color}">${user.avatar?`<img src="${user.avatar}"/>`:escHtml(user.initials||'?')}</div>
      <div class="contact-meta"><div class="contact-name">${escHtml(user.name)}</div><div class="contact-role">${escHtml(user.role||'')}</div></div>
      ${selSet.has(user.id)?'<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>':''}`;
    item.onclick=()=>{if(selSet.has(user.id))selSet.delete(user.id);else selSet.add(user.id);onChange();renderGroupMemberList(containerId,users,selSet,onChange);};
    el.appendChild(item);
  });
}

function updateSelectedChips(containerId,users,selSet,removeFn){
  const el=document.getElementById(containerId);el.innerHTML='';
  selSet.forEach(uid=>{
    const u=users.find(x=>x.id===uid);if(!u)return;
    const chip=document.createElement('div');chip.className='selected-chip';
    chip.innerHTML=`<div class="avatar" style="width:22px;height:22px;font-size:10px;background:${u.color}">${escHtml(u.initials||'?')}</div><span>${escHtml(u.name.split(' ')[0])}</span><button onclick="${removeFn}('${uid}')">✕</button>`;
    el.appendChild(chip);
  });
}

function removeFromGroup(uid){
  groupSelIDs.delete(uid);
  const allU=Object.values(allUsers).filter(u=>u.id!==window.currentUser.id&&u.active);
  renderGroupMemberList('group-member-list',allU,groupSelIDs,()=>updateSelectedChips('selected-members',allU,groupSelIDs,'removeFromGroup'));
  updateSelectedChips('selected-members',allU,groupSelIDs,'removeFromGroup');
}

async function createGroup(){
  const name=document.getElementById('group-name-input').value.trim();
  if(!name){showToast('Enter a group name');return;}
  if(groupSelIDs.size===0){showToast('Add at least one member');return;}
  const me=window.currentUser;
  const members=[me.id,...groupSelIDs];
  const chat={id:'grp_'+Date.now(),type:'group',name,members,admins:[me.id],color:randomColor(),onlyAdminCanMessage:false,createdAt:Date.now(),lastMessage:me.name+' created the group',lastMessageAt:Date.now(),unread:0};
  await DB.put('chats',chat);allChats.unshift(chat);renderChatList(allChats);
  closeModalById('create-group-modal');openChat(chat.id);showToast(`Group "${name}" created`);
  await DB.logActivity('Group','Group "'+name+'" created by '+me.name);
}

/* ══ Chat Info / Group Settings ══ */
function openChatInfo(){
  if(!currentChatId)return;
  const chat=allChats.find(c=>c.id===currentChatId);if(!chat)return;
  const me=window.currentUser;
  const d=getChatDisplay(chat);
  const isAdmin=chat.type==='group'&&chat.admins&&chat.admins.includes(me.id);
  let html=`<div class="modal-header"><h3>${chat.type==='group'?'Group Info':'Contact Info'}</h3><button class="icon-btn" onclick="closeModalById('chat-info-modal')">✕</button></div>
  <div class="chat-info-header">
    <div class="avatar xl" style="background:${d.color}">${d.avatar?`<img src="${d.avatar}"/>`:escHtml(d.initials)}</div>
    <div class="chat-name">${escHtml(d.name)}</div>
    <div class="chat-sub">${chat.type==='group'?chat.members.length+' members':'Direct message'}</div>
  </div>`;

  if(chat.type==='group'){
    if(isAdmin){
      html+=`<div class="section-title">Admin Controls</div>
      <div class="group-settings-row">
        <div><div class="group-settings-label">Only admins can send messages</div><div class="group-settings-sub">Members can still react to messages</div></div>
        <label class="toggle"><input type="checkbox" ${chat.onlyAdminCanMessage?'checked':''} onchange="toggleOnlyAdmin('${chat.id}',this.checked)"/><span class="toggle-slider"></span></label>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn-secondary" style="font-size:13px;flex:1" onclick="openAddGroupMembers('${chat.id}')">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg> Add Members
        </button>
      </div>`;
    }
    html+=`<div class="section-title">Members (${chat.members.length})</div>`;
    chat.members.forEach(uid=>{
      const u=allUsers[uid]||{name:'Unknown',initials:'?',color:'#555',role:''};
      const displayName=uid===me.id?'You':u.name;
      const isAdm=chat.admins&&chat.admins.includes(uid);
      const canRemove=isAdmin&&uid!==me.id;
      html+=`<div class="group-member-item">
        <div class="avatar sm" style="background:${u.color}">${u.avatar?`<img src="${u.avatar}"/>`:escHtml(u.initials||'?')}</div>
        <div style="flex:1"><div style="font-weight:500;font-size:14px">${escHtml(displayName)}</div><div style="font-size:12px;color:var(--tm)">${escHtml(u.role||'')}</div></div>
        ${isAdm?'<span class="member-tag">Admin</span>':''}
        ${canRemove?`<button class="tbl-btn danger" style="margin-left:8px;font-size:12px" onclick="removeGroupMember('${chat.id}','${uid}')">Remove</button>`:''}
      </div>`;
    });
    html+=`<button class="btn-primary" style="background:var(--red);margin-top:4px;font-size:14px" onclick="leaveGroup('${chat.id}')">Leave Group</button>`;
  }else{
    const oid=chat.members.find(id=>id!==me.id);
    const o=allUsers[oid]||{};
    html+=`<div style="display:flex;flex-direction:column;gap:8px;padding:4px 0">
      <div class="section-title">Details</div>
      <div style="font-size:13px;color:var(--t2)">Email</div><div style="font-size:15px">${escHtml(o.email||'—')}</div>
      <div style="font-size:13px;color:var(--t2);margin-top:4px">Role</div><div style="font-size:15px">${escHtml(o.role||'—')}</div>
    </div>`;
  }
  document.getElementById('chat-info-content').innerHTML=html;
  openModalById('chat-info-modal');
}

async function removeGroupMember(chatId,uid){
  if(!confirm('Remove this member from the group?'))return;
  const chat=allChats.find(c=>c.id===chatId);if(!chat)return;
  const u=allUsers[uid];
  chat.members=chat.members.filter(id=>id!==uid);
  if(chat.admins)chat.admins=chat.admins.filter(id=>id!==uid);
  await DB.put('chats',chat);
  await loadChats();
  closeModalById('chat-info-modal');
  openChatInfo(); // refresh
  showToast(`${u?.name||'Member'} removed from group`);
  await DB.logActivity('Group',`${u?.name||uid} removed from "${chat.name}" by ${window.currentUser.name}`);
}

async function toggleOnlyAdmin(chatId,val){
  const chat=allChats.find(c=>c.id===chatId);if(!chat)return;
  chat.onlyAdminCanMessage=val;await DB.put('chats',chat);
  const me=window.currentUser;
  const isAdmin=chat.admins&&chat.admins.includes(me.id);
  const locked=val&&!isAdmin;
  document.getElementById('input-area').style.display=locked?'none':'';
  document.getElementById('chat-locked-banner').classList.toggle('hidden',!locked);
  showToast(val?'Only admins can message now':'All members can message');
  await DB.logActivity('Group','Messaging restriction changed in "'+chat.name+'"');
}

async function openAddGroupMembers(chatId){
  closeModalById('chat-info-modal');
  addGroupSelIDs=new Set();
  const chat=allChats.find(c=>c.id===chatId);if(!chat)return;
  const users=await DB.getAll('users');
  const nonMembers=users.filter(u=>u.active&&!chat.members.includes(u.id));
  if(!nonMembers.length){showToast('All active employees are already in this group');return;}
  renderGroupMemberList('add-group-member-list',nonMembers,addGroupSelIDs,()=>updateSelectedChips('add-group-selected',nonMembers,addGroupSelIDs,'removeFromAddGroup'));
  document.getElementById('add-group-selected').innerHTML='';
  document.getElementById('add-group-members-modal').dataset.chatId=chatId;
  openModalById('add-group-members-modal');
}
function removeFromAddGroup(uid){addGroupSelIDs.delete(uid);}

async function confirmAddGroupMembers(){
  if(!addGroupSelIDs.size){showToast('Select at least one member');return;}
  const chatId=document.getElementById('add-group-members-modal').dataset.chatId;
  const chat=allChats.find(c=>c.id===chatId);if(!chat)return;
  addGroupSelIDs.forEach(uid=>{if(!chat.members.includes(uid))chat.members.push(uid);});
  await DB.put('chats',chat);
  await loadChats();
  closeModalById('add-group-members-modal');
  openChat(chatId);showToast(`${addGroupSelIDs.size} member(s) added`);
}

async function leaveGroup(chatId){
  if(!confirm('Leave this group?'))return;
  const chat=allChats.find(c=>c.id===chatId);const me=window.currentUser;
  if(chat){
    chat.members=chat.members.filter(id=>id!==me.id);
    await DB.put('chats',chat);allChats=allChats.filter(c=>c.id!==chatId);
    renderChatList(allChats);closeModalById('chat-info-modal');
    currentChatId=null;
    document.getElementById('chat-view').classList.add('hidden');
    document.getElementById('empty-state').classList.remove('hidden');
    showToast('You left the group');
  }
}

/* ══ Three-dot chat menu ══ */
function openChatMenu(){
  const chat=allChats.find(c=>c.id===currentChatId);if(!chat)return;
  const me=window.currentUser;
  const isAdmin=chat.type==='group'&&chat.admins&&chat.admins.includes(me.id);
  const menu=document.getElementById('ctx-menu');
  const items=[
    {label:'🔍  Search in chat',action:openInChatSearch},
    {label:'ℹ️  Chat Info',action:openChatInfo},
  ];
  if(chat.type==='group'&&isAdmin){
    items.push({label:'⚙️  Group Settings',action:openChatInfo});
    items.push({label:'➕  Add Members',action:()=>openAddGroupMembers(chat.id)});
  }
  if(chat.type==='dm'){
    items.push({label:'🗑️  Clear Chat',action:()=>clearDMChat(chat.id),danger:true});
  }
  menu.innerHTML=items.map((it,i)=>`<div class="ctx-item${it.danger?' danger':''}" onclick="menuAction(${i})">${escHtml(it.label)}</div>`).join('');
  menu._actions=items.map(it=>it.action);
  const btn=document.querySelector('.chat-header .header-actions .icon-btn:last-child');
  const rect=btn.getBoundingClientRect();
  menu.style.right=(window.innerWidth-rect.right)+'px';menu.style.top=(rect.bottom+4)+'px';menu.style.left='auto';
  menu.classList.remove('hidden');
}
function menuAction(i){const m=document.getElementById('ctx-menu');if(m._actions&&m._actions[i])m._actions[i]();closeCtxMenu();}

async function clearDMChat(chatId){
  if(!confirm('Clear all messages in this chat? (Only clears for you)'))return;
  const me=window.currentUser;
  const msgs=await DB.getByIndex('messages','chatId',chatId);
  for(const m of msgs){
    m.deletedFor=m.deletedFor||[];
    if(!m.deletedFor.includes(me.id))m.deletedFor.push(me.id);
    await DB.put('messages',m);
  }
  await loadMessages(chatId);showToast('Chat cleared');
}

/* ══ Filter chats ══ */
function filterChats(q){
  if(!q){renderChatList(allChats);return;}
  const l=q.toLowerCase();
  renderChatList(allChats.filter(c=>{const d=getChatDisplay(c);return d.name.toLowerCase().includes(l)||(c.lastMessage||'').toLowerCase().includes(l);}));
}

/* ══ Media viewer ══ */
function viewMedia(url,type){
  const o=document.createElement('div');
  o.style.cssText='position:fixed;inset:0;background:rgba(0,0,0,.92);z-index:9999;display:grid;place-items:center;cursor:pointer;';
  o.innerHTML=type==='image'?`<img src="${url}" style="max-width:95vw;max-height:90vh;border-radius:8px"/>`:
    `<video src="${url}" controls autoplay style="max-width:95vw;max-height:90vh;border-radius:8px"></video>`;
  const closeBtn=document.createElement('button');
  closeBtn.style.cssText='position:absolute;top:16px;right:16px;color:white;font-size:28px;background:rgba(0,0,0,.5);border-radius:50%;width:40px;height:40px;display:grid;place-items:center;';
  closeBtn.textContent='✕';closeBtn.onclick=()=>document.body.removeChild(o);
  o.appendChild(closeBtn);
  o.onclick=e=>{if(e.target===o)document.body.removeChild(o);};
  document.body.appendChild(o);
}

/* ══ Mobile ══ */
function closeChatMobile(){
  if(window.innerWidth<=640){document.getElementById('sidebar').classList.remove('hidden-mobile');document.getElementById('chat-view').classList.add('hidden');document.getElementById('empty-state').classList.remove('hidden');}
}

function formatMsgText(text=''){
  text=escHtml(text);
  text=text.replace(/(https?:\/\/[^\s]+)/g,'<a href="$1" target="_blank" style="color:var(--accent)">$1</a>');
  text=text.replace(/\*([^*]+)\*/g,'<strong>$1</strong>');
  text=text.replace(/_([^_]+)_/g,'<em>$1</em>');
  text=text.replace(/`([^`]+)`/g,'<code style="font-family:var(--mono);background:rgba(0,0,0,.2);padding:1px 5px;border-radius:4px">$1</code>');
  return text;
}
