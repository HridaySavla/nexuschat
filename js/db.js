/* ═══════════════════════════════════════════════════
   db.js  —  IndexedDB wrapper + seed data
   Nexus v5 — Production Ready
═══════════════════════════════════════════════════ */
const DB_NAME = 'nexus_v5', DB_VER = 1;
let _db = null;

const DB = {
  async open() {
    if (_db) return _db;
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, DB_VER);
      req.onupgradeneeded = e => {
        const d = e.target.result;
        if (!d.objectStoreNames.contains('users')) {
          const s = d.createObjectStore('users', { keyPath: 'id' });
          s.createIndex('email', 'email', { unique: true });
        }
        if (!d.objectStoreNames.contains('chats'))
          d.createObjectStore('chats', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('messages')) {
          const s = d.createObjectStore('messages', { keyPath: 'id' });
          s.createIndex('chatId', 'chatId');
        }
        if (!d.objectStoreNames.contains('dmRequests')) {
          const s = d.createObjectStore('dmRequests', { keyPath: 'id' });
          s.createIndex('toId', 'toId');
          s.createIndex('fromId', 'fromId');
        }
        if (!d.objectStoreNames.contains('meta'))
          d.createObjectStore('meta', { keyPath: 'key' });
        if (!d.objectStoreNames.contains('activityLog'))
          d.createObjectStore('activityLog', { keyPath: 'id', autoIncrement: true });
      };
      req.onsuccess = e => { _db = e.target.result; res(_db); };
      req.onerror   = e => rej(e.target.error);
    });
  },

  async put(store, obj) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, 'readwrite');
      const r  = tx.objectStore(store).put(obj);
      r.onsuccess = () => res(r.result);
      r.onerror   = () => rej(r.error);
    });
  },

  async get(store, key) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, 'readonly');
      const r  = tx.objectStore(store).get(key);
      r.onsuccess = () => res(r.result);
      r.onerror   = () => rej(r.error);
    });
  },

  async getAll(store) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, 'readonly');
      const r  = tx.objectStore(store).getAll();
      r.onsuccess = () => res(r.result);
      r.onerror   = () => rej(r.error);
    });
  },

  async getByIndex(store, index, value) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, 'readonly');
      const r  = tx.objectStore(store).index(index).getAll(value);
      r.onsuccess = () => res(r.result);
      r.onerror   = () => rej(r.error);
    });
  },

  async delete(store, key) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction(store, 'readwrite');
      const r  = tx.objectStore(store).delete(key);
      r.onsuccess = () => res();
      r.onerror   = () => rej(r.error);
    });
  },

  async setMeta(k, v) { return this.put('meta', { key: k, value: v }); },
  async getMeta(k) { const r = await this.get('meta', k); return r ? r.value : null; },

  async logActivity(action, detail) {
    const d = await this.open();
    return new Promise((res, rej) => {
      const tx = d.transaction('activityLog', 'readwrite');
      const r  = tx.objectStore('activityLog').add({ action, detail, at: Date.now() });
      r.onsuccess = () => res();
      r.onerror   = () => rej(r.error);
    });
  }
};

/* ── Seed demo data ── */
async function seedDemoData() {
  if (await DB.getMeta('nexus_v5_seeded')) return;

  const users = [
    { id:'u_admin', email:'admin@company.com', password:'admin123', name:'Admin', designation:'System Administrator', department:'IT', isAdmin:true, active:true, canCreateGroup:true, initials:'AD', color:'#6366f1', avatar:'', createdAt: Date.now()-86400000*30 },
    { id:'u_raj2',  email:'raj2@company.com',  password:'admin123', name:'Raj Mehta', designation:'CTO', department:'Engineering', isAdmin:true, active:true, canCreateGroup:true, initials:'RM', color:'#8b5cf6', avatar:'', createdAt: Date.now()-86400000*28 },
    { id:'u_priya', email:'priya@company.com', password:'pass123',  name:'Priya Sharma',  designation:'Product Manager',   department:'Product',     isAdmin:false, active:true,  canCreateGroup:true,  initials:'PS', color:'#6366f1', avatar:'', createdAt: Date.now()-86400000*20 },
    { id:'u_raj',   email:'raj@company.com',   password:'pass123',  name:'Raj Patel',     designation:'Senior Engineer',   department:'Engineering', isAdmin:false, active:true,  canCreateGroup:false, initials:'RP', color:'#ec4899', avatar:'', createdAt: Date.now()-86400000*18 },
    { id:'u_neha',  email:'neha@company.com',  password:'pass123',  name:'Neha Gupta',    designation:'UX Designer',       department:'Design',      isAdmin:false, active:true,  canCreateGroup:false, initials:'NG', color:'#f59e0b', avatar:'', createdAt: Date.now()-86400000*15 },
    { id:'u_arjun', email:'arjun@company.com', password:'pass123',  name:'Arjun Mehta',   designation:'Data Analyst',      department:'Analytics',   isAdmin:false, active:true,  canCreateGroup:false, initials:'AM', color:'#10b981', avatar:'', createdAt: Date.now()-86400000*10 },
    { id:'u_kavya', email:'kavya@company.com', password:'pass123',  name:'Kavya Reddy',   designation:'Marketing Lead',    department:'Marketing',   isAdmin:false, active:false, canCreateGroup:false, initials:'KR', color:'#ef4444', avatar:'', createdAt: Date.now()-86400000*5  },
  ];
  for (const u of users) await DB.put('users', u);

  const chats = [
    { id:'chat_eng',    type:'group', name:'⚡ Engineering', members:['u_priya','u_raj','u_arjun'], admins:['u_raj'],   color:'#6366f1', onlyAdminCanMessage:false, createdAt: Date.now()-86400000*7,  lastMessage:'Deployment is live 🚀',  lastMessageAt: Date.now()-3600000,   unread:3, favouritedBy:[] },
    { id:'chat_design', type:'group', name:'🎨 Design & PM', members:['u_priya','u_neha'],          admins:['u_priya'], color:'#f59e0b', onlyAdminCanMessage:false, createdAt: Date.now()-86400000*3,  lastMessage:'New Figma file shared',  lastMessageAt: Date.now()-18000000,  unread:0, favouritedBy:[] },
  ];
  for (const c of chats) await DB.put('chats', c);

  const now = Date.now();
  const msgs = [
    { id:'m1', chatId:'chat_eng',    senderId:'u_raj',   text:'Morning! Pushed the hotfix.',        type:'text', at: now-3700000 },
    { id:'m2', chatId:'chat_eng',    senderId:'u_arjun', text:'Running the CI pipeline now ⚙️',     type:'text', at: now-3680000 },
    { id:'m3', chatId:'chat_eng',    senderId:'u_raj',   text:'Deployment is live 🚀',              type:'text', at: now-3600000 },
    { id:'m4', chatId:'chat_design', senderId:'u_neha',  text:'Updated the component library 🎨', type:'text', at: now-20000000 },
    { id:'m5', chatId:'chat_design', senderId:'u_priya', text:'New Figma file shared',             type:'text', at: now-18000000 },
  ];
  for (const m of msgs) await DB.put('messages', m);

  await DB.setMeta('nexus_v5_seeded', true);
  await DB.logActivity('System', 'Nexus v5 initialized');
}

/* ── Shared helpers ── */
function getInitials(n) { return (n||'?').split(' ').filter(Boolean).map(w=>w[0].toUpperCase()).slice(0,2).join(''); }
function randomColor()  { return ['#6366f1','#ec4899','#f59e0b','#10b981','#ef4444','#8b5cf6','#06b6d4','#f97316'][Math.floor(Math.random()*8)]; }
function escHtml(s='')  { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
function sleep(ms)       { return new Promise(r => setTimeout(r, ms)); }

function formatTime(ts) {
  if (!ts) return '';
  const d = new Date(ts), n = new Date();
  if ((n-d) < 86400000 && d.getDate() === n.getDate())
    return d.toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  if ((n-d) < 172800000) return 'Yesterday';
  return d.toLocaleDateString([], { day:'numeric', month:'short' });
}

function formatDate(ts) {
  if (!ts) return '';
  const d = new Date(ts), n = new Date();
  if ((n-d) < 86400000 && d.getDate() === n.getDate()) return 'Today';
  if ((n-d) < 172800000) return 'Yesterday';
  return d.toLocaleDateString([], { weekday:'long', day:'numeric', month:'long' });
}

function formatFileSize(b) {
  if (b < 1024) return b + ' B';
  if (b < 1048576) return (b/1024).toFixed(1) + ' KB';
  return (b/1048576).toFixed(1) + ' MB';
}

function formatAudioDur(s) { return Math.floor(s/60) + ':' + (s%60 < 10 ? '0' : '') + (s%60); }
