/* ═══ auth.js ═══ */
function showStep(id){document.querySelectorAll('.auth-step').forEach(e=>e.classList.remove('active'));const el=document.getElementById(id);if(el)el.classList.add('active');}

async function doLogin(){
  const email=document.getElementById('login-email').value.trim().toLowerCase();
  const pw=document.getElementById('login-password').value;
  const errEl=document.getElementById('login-error');
  errEl.classList.add('hidden');
  if(!email||!pw){showErr(errEl,'Please enter email and password.');return;}
  const btn=document.querySelector('#step-login .btn-primary');
  btn.disabled=true;btn.querySelector('span').textContent='Signing in…';
  await sleep(400);
  const users=await DB.getAll('users');
  const user=users.find(u=>u.email===email&&u.password===pw);
  if(!user){showErr(errEl,'Invalid email or password.');btn.disabled=false;btn.querySelector('span').textContent='Sign In';return;}
  if(!user.active){showErr(errEl,'Your account has been deactivated. Contact your administrator.');btn.disabled=false;btn.querySelector('span').textContent='Sign In';return;}
  btn.disabled=false;btn.querySelector('span').textContent='Sign In';
  await DB.setMeta('currentUserId',user.id);
  window.currentUser=user;
  await DB.logActivity('Login',`${user.name} signed in`);
  if(user.isAdmin){initAdminDashboard();}else{await initApp();}
}

function previewAvatar(e){
  const file=e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=ev=>{window._pendingAvatarDataURL=ev.target.result;document.getElementById('avatar-preview').innerHTML=`<img src="${ev.target.result}"/>`;};
  reader.readAsDataURL(file);
}

async function logout(){
  if(!confirm('Sign out of Nexus?'))return;
  const uid=await DB.getMeta('currentUserId');
  if(uid){const u=await DB.get('users',uid);if(u)await DB.logActivity('Logout',`${u.name} signed out`);}
  await DB.setMeta('currentUserId',null);
  window.currentUser=null;window.currentChatId=null;currentChatId=null;allChats=[];allUsers={};
  document.querySelectorAll('.screen').forEach(s=>{s.classList.remove('active');s.style.display='';});
  document.getElementById('login-email').value='';
  document.getElementById('login-password').value='';
  document.getElementById('login-error').classList.add('hidden');
  showStep('step-login');
  document.getElementById('auth-screen').classList.add('active');
  ['settings-modal','edit-profile-modal','change-pw-modal','chat-info-modal','new-chat-modal','create-group-modal'].forEach(closeModalById);
  showToast('Signed out');
}

function togglePw(inputId,btn){
  const inp=document.getElementById(inputId);
  const show=inp.type==='password';inp.type=show?'text':'password';
  btn.style.opacity=show?'1':'0.5';
}
function showErr(el,msg){el.textContent=msg;el.classList.remove('hidden');}

/* Change password (for employees — self-service) */
function openChangePw(){
  document.getElementById('cpw-current').value='';
  document.getElementById('cpw-new').value='';
  document.getElementById('cpw-confirm').value='';
  document.getElementById('cpw-error').classList.add('hidden');
  closeModalById('settings-modal');
  openModalById('change-pw-modal');
}

async function doChangePw(){
  const current=document.getElementById('cpw-current').value;
  const nw=document.getElementById('cpw-new').value;
  const confirm2=document.getElementById('cpw-confirm').value;
  const errEl=document.getElementById('cpw-error');
  errEl.classList.add('hidden');
  const me=window.currentUser;
  if(me.password!==current){showErr(errEl,'Current password is incorrect.');return;}
  if(nw.length<6){showErr(errEl,'New password must be at least 6 characters.');return;}
  if(nw!==confirm2){showErr(errEl,'Passwords do not match.');return;}
  me.password=nw;
  await DB.put('users',me);
  window.currentUser=me;
  await DB.logActivity('Security','Password changed by '+me.name);
  closeModalById('change-pw-modal');
  showToast('Password changed successfully ✓');
}

/* Avatar upload for edit profile */
function previewEditAvatar(e){
  const file=e.target.files[0];if(!file)return;
  const reader=new FileReader();
  reader.onload=ev=>{window._editAvatarDataURL=ev.target.result;document.getElementById('edit-avatar-preview').innerHTML=`<img src="${ev.target.result}"/>`;};
  reader.readAsDataURL(file);
}
