/* ═══ db.js — IndexedDB + helpers ═══ */
const DB_NAME='nexus_db_v3',DB_VER=3;
let _db=null;
const DB={
  async open(){
    if(_db)return _db;
    return new Promise((res,rej)=>{
      const req=indexedDB.open(DB_NAME,DB_VER);
      req.onupgradeneeded=e=>{
        const d=e.target.result;
        if(!d.objectStoreNames.contains('users')){const s=d.createObjectStore('users',{keyPath:'id'});s.createIndex('email','email',{unique:true});}
        if(!d.objectStoreNames.contains('chats'))d.createObjectStore('chats',{keyPath:'id'});
        if(!d.objectStoreNames.contains('messages')){const s=d.createObjectStore('messages',{keyPath:'id'});s.createIndex('chatId','chatId',{unique:false});}
        if(!d.objectStoreNames.contains('meta'))d.createObjectStore('meta',{keyPath:'key'});
        if(!d.objectStoreNames.contains('activityLog'))d.createObjectStore('activityLog',{keyPath:'id',autoIncrement:true});
        if(!d.objectStoreNames.contains('dmRequests')){
          const s=d.createObjectStore('dmRequests',{keyPath:'id'});
          s.createIndex('toId','toId',{unique:false});
          s.createIndex('fromId','fromId',{unique:false});
        }
      };
      req.onsuccess=e=>{_db=e.target.result;res(_db)};
      req.onerror=e=>rej(e.target.error);
    });
  },
  async put(store,obj){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction(store,'readwrite');const r=tx.objectStore(store).put(obj);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});},
  async get(store,key){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction(store,'readonly');const r=tx.objectStore(store).get(key);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});},
  async getAll(store){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction(store,'readonly');const r=tx.objectStore(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});},
  async getByIndex(store,index,value){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction(store,'readonly');const r=tx.objectStore(store).index(index).getAll(value);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});},
  async delete(store,key){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction(store,'readwrite');const r=tx.objectStore(store).delete(key);r.onsuccess=()=>res();r.onerror=()=>rej(r.error)});},
  async setMeta(k,v){return this.put('meta',{key:k,value:v});},
  async getMeta(k){const r=await this.get('meta',k);return r?r.value:null;},
  async logActivity(action,detail){const d=await this.open();return new Promise((res,rej)=>{const tx=d.transaction('activityLog','readwrite');const r=tx.objectStore('activityLog').add({action,detail,at:Date.now()});r.onsuccess=()=>res();r.onerror=()=>rej(r.error);});}
};

async function seedDemoData(){
  const seeded=await DB.getMeta('seeded_v3');
  if(seeded)return;
  const users=[
    {id:'u_admin',email:'admin@company.com',password:'admin123',name:'Admin',role:'System Administrator',isAdmin:true,active:true,canCreateGroup:true,initials:'AD',color:'#6366f1',avatar:'',createdAt:Date.now()-86400000*30},
    {id:'u_priya',email:'priya@company.com',password:'pass123',name:'Priya Sharma',role:'Product Manager',isAdmin:false,active:true,canCreateGroup:true,initials:'PS',color:'#6366f1',avatar:'',createdAt:Date.now()-86400000*20},
    {id:'u_raj',  email:'raj@company.com',  password:'pass123',name:'Raj Patel',  role:'Senior Engineer',isAdmin:false,active:true,canCreateGroup:false,initials:'RP',color:'#ec4899',avatar:'',createdAt:Date.now()-86400000*18},
    {id:'u_neha', email:'neha@company.com', password:'pass123',name:'Neha Gupta', role:'UX Designer',   isAdmin:false,active:true,canCreateGroup:false,initials:'NG',color:'#f59e0b',avatar:'',createdAt:Date.now()-86400000*15},
    {id:'u_arjun',email:'arjun@company.com',password:'pass123',name:'Arjun Mehta',role:'Data Analyst',  isAdmin:false,active:true,canCreateGroup:false,initials:'AM',color:'#10b981',avatar:'',createdAt:Date.now()-86400000*10},
  ];
  for(const u of users)await DB.put('users',u);
  const chats=[
    {id:'chat_eng',type:'group',name:'⚡ Engineering',members:['u_priya','u_raj','u_arjun'],admins:['u_raj'],color:'#6366f1',onlyAdminCanMessage:false,createdAt:Date.now()-86400000*7,lastMessage:'Deployment is live 🚀',lastMessageAt:Date.now()-3600000,unread:3},
    {id:'chat_design',type:'group',name:'🎨 Design & PM',members:['u_priya','u_neha'],admins:['u_priya'],color:'#f59e0b',onlyAdminCanMessage:false,createdAt:Date.now()-86400000*3,lastMessage:'New Figma file shared',lastMessageAt:Date.now()-18000000,unread:0},
  ];
  for(const c of chats)await DB.put('chats',c);
  const now=Date.now();
  const msgs=[
    {id:'m1',chatId:'chat_eng',senderId:'u_raj',text:'Morning! Just pushed the hotfix.',type:'text',at:now-3700000},
    {id:'m2',chatId:'chat_eng',senderId:'u_arjun',text:'Running the CI pipeline now ⚙️',type:'text',at:now-3680000},
    {id:'m3',chatId:'chat_eng',senderId:'u_raj',text:'Deployment is live 🚀',type:'text',at:now-3600000},
    {id:'m4',chatId:'chat_design',senderId:'u_neha',text:'Updated the component library 🎨',type:'text',at:now-20000000},
    {id:'m5',chatId:'chat_design',senderId:'u_priya',text:'New Figma file shared',type:'text',at:now-18000000},
  ];
  for(const m of msgs)await DB.put('messages',m);
  await DB.setMeta('seeded_v3',true);
  await DB.logActivity('System','Nexus v3 initialized');
}

function getInitials(n){return(n||'?').split(' ').filter(Boolean).map(w=>w[0].toUpperCase()).slice(0,2).join('');}
function randomColor(){const c=['#6366f1','#ec4899','#f59e0b','#10b981','#ef4444','#8b5cf6','#06b6d4','#f97316'];return c[Math.floor(Math.random()*c.length)];}
function escHtml(s=''){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function formatTime(ts){if(!ts)return'';const d=new Date(ts),n=new Date();if((n-d)<86400000&&d.getDate()===n.getDate())return d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});if((n-d)<172800000)return'Yesterday';return d.toLocaleDateString([],{day:'numeric',month:'short'});}
function formatDate(ts){if(!ts)return'';const d=new Date(ts),n=new Date();if((n-d)<86400000&&d.getDate()===n.getDate())return'Today';if((n-d)<172800000)return'Yesterday';return d.toLocaleDateString([],{weekday:'long',day:'numeric',month:'long'});}
function formatFileSize(b){if(b<1024)return b+' B';if(b<1048576)return(b/1024).toFixed(1)+' KB';return(b/1048576).toFixed(1)+' MB';}
function sleep(ms){return new Promise(r=>setTimeout(r,ms));}
