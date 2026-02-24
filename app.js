const DB_KEY = 'travelops-db-v1';
const SESSION_KEY = 'travelops-session';
const bc = 'BroadcastChannel' in window ? new BroadcastChannel('travelops-sync') : null;

const seed = {
  users: [
    { id: crypto.randomUUID(), name: 'Admin User', email: 'admin@travelops.local', password: 'admin123', role: 'Admin' },
    { id: crypto.randomUUID(), name: 'Staff User', email: 'staff@travelops.local', password: 'staff123', role: 'Staff' }
  ],
  clients: [{ id: crypto.randomUUID(), full_name: 'Jane Doe', email: 'jane@example.com', phone: '+1 555-0100', notes: 'VIP traveler' }],
  tours: [{ id: crypto.randomUUID(), tour_name: 'Bali Escape', duration: '5D/4N', route: 'Ubud - Kuta - Nusa Dua', template_itinerary: 'Day 1 arrival...' }],
  bookings: [],
  confirmations: []
};

const statusColors = { Confirmed: '#22c55e', Pending: '#facc15', Cancelled: '#ef4444' };

function db() {
  const data = localStorage.getItem(DB_KEY);
  if (!data) {
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return structuredClone(seed);
  }
  return JSON.parse(data);
}
function save(data) {
  localStorage.setItem(DB_KEY, JSON.stringify(data));
  if (bc) bc.postMessage('refresh');
  render();
}
function session() { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
function setSession(user) { localStorage.setItem(SESSION_KEY, JSON.stringify(user)); render(); }
function logout() { localStorage.removeItem(SESSION_KEY); render(); }
function requireAuth() { return !!session(); }
function isAdmin() { return session()?.role === 'Admin'; }

function exportCSV(rows) {
  const headers = Object.keys(rows[0] || {});
  const body = rows.map(r => headers.map(h => JSON.stringify(r[h] ?? '')).join(',')).join('\n');
  return [headers.join(','), body].filter(Boolean).join('\n');
}
function download(name, text) {
  const blob = new Blob([text], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

function loginView() {
  app.innerHTML = `
    <div class="login-wrap">
      <div class="card">
        <h2>TravelOps Login</h2>
        <p class="notice">Private internal app. Login required.</p>
        <label>Email</label><input id="email" placeholder="you@company.com">
        <label>Password</label><input id="pass" type="password" placeholder="••••••••">
        <div class="row" style="margin-top:.8rem">
          <button class="btn" id="login">Login</button>
          <button class="btn secondary" id="google">Sign in with Google</button>
        </div>
        <p class="notice">Demo admin: admin@travelops.local / admin123</p>
      </div>
    </div>`;
  document.getElementById('login').onclick = () => {
    const data = db();
    const user = data.users.find(u => u.email === email.value && u.password === pass.value);
    if (!user) return alert('Invalid credentials');
    setSession({ id: user.id, name: user.name, email: user.email, role: user.role });
  };
  document.getElementById('google').onclick = () => {
    const user = db().users[0];
    setSession({ id: user.id, name: user.name, email: user.email, role: user.role });
  };
}

function shell(content, page='dashboard') {
  const nav = ['dashboard','bookings','calendar','clients', ...(isAdmin()?['settings']:[])];
  return `<div class="layout"><aside class="sidebar"><div class="brand">TravelOps</div>
    <div class="notice">${session().name} (${session().role})</div><div class="nav" style="margin-top:1rem">
    ${nav.map(n=>`<button data-nav="${n}" class="${n===page?'active':''}">${n[0].toUpperCase()+n.slice(1)}</button>`).join('')}
    <button data-nav="logout">Logout</button></div></aside>
    <main class="main">${content}</main></div>`;
}

function dashboard() {
  const data = db();
  const total = data.bookings.length;
  const upcoming = data.bookings.filter(b => new Date(b.start_date) >= new Date()).length;
  const pending = data.bookings.filter(b => b.status === 'Pending').length;
  return shell(`<h1>Dashboard</h1><div class="row">
    <div class="card stat"><label>Total bookings</label><h2>${total}</h2></div>
    <div class="card stat"><label>Upcoming tours</label><h2>${upcoming}</h2></div>
    <div class="card stat"><label>Pending confirmations</label><h2>${pending}</h2></div>
  </div><div class="row" style="margin-top:1rem">
  <button class="btn" data-nav="bookings">Open bookings</button>
  <button class="btn" data-nav="calendar">Open calendar</button>
  <button class="btn" data-nav="clients">Open clients</button></div>`,'dashboard');
}

function bookings() {
  const data = db();
  const rows = data.bookings.map(b => {
    const c = data.clients.find(x=>x.id===b.client);
    const t = data.tours.find(x=>x.id===b.tour);
    return `<tr><td>${c?.full_name||'-'}</td><td>${t?.tour_name||'-'}</td><td>${b.start_date}</td><td><span class="badge ${b.status}">${b.status}</span></td><td><button class="btn secondary" data-open="${b.id}">Open</button></td></tr>`;
  }).join('');
  return shell(`<h1>Bookings</h1>
  <div class="card"><div class="row">
  <div style="flex:1"><label>Client</label><select id="clientSel">${data.clients.map(c=>`<option value="${c.id}">${c.full_name}</option>`).join('')}</select></div>
  <div style="flex:1"><label>Tour</label><select id="tourSel">${data.tours.map(t=>`<option value="${t.id}">${t.tour_name}</option>`).join('')}</select></div>
  <div><label>Start</label><input id="start" type="date"></div><div><label>End</label><input id="end" type="date"></div>
  <div><label>Status</label><select id="status"><option>Pending</option><option>Confirmed</option><option>Cancelled</option></select></div>
  </div><label>Notes</label><textarea id="notes"></textarea><button class="btn" id="addBook">Add Booking</button></div>
  <div class="card" style="margin-top:1rem"><table class="table"><thead><tr><th>Client</th><th>Tour</th><th>Start</th><th>Status</th><th></th></tr></thead><tbody>${rows || '<tr><td colspan="5">No bookings yet</td></tr>'}</tbody></table></div>
  <div id="details"></div>`,'bookings');
}

function bookingDetails(id) {
  const data = db();
  const b = data.bookings.find(x=>x.id===id); if (!b) return;
  let conf = data.confirmations.find(c=>c.booking===id);
  if (!conf) {
    conf = { id: crypto.randomUUID(), booking:id, itinerary_confirmed:false, hotel_confirmed:false, driver_confirmed:false, transport_confirmed:false, city_guide_confirmed:false };
    data.confirmations.push(conf); save(data);
  }
  const checks = ['itinerary_confirmed','hotel_confirmed','driver_confirmed','transport_confirmed','city_guide_confirmed'];
  details.innerHTML = `<div class="card" style="margin-top:1rem"><h3>Booking details</h3>${checks.map(k=>`<label><input type="checkbox" data-check="${k}" ${conf[k]?'checked':''}> ${k.replaceAll('_',' ')}</label>`).join('')}</div>`;
  details.querySelectorAll('[data-check]').forEach(el=>el.onchange = e => {
    const d = db();
    const c = d.confirmations.find(x=>x.booking===id);
    c[e.target.dataset.check] = e.target.checked;
    save(d);
  });
}

function clients() {
  const data = db();
  return shell(`<h1>Clients</h1><div class="card"><div class="row">
  <div style="flex:1"><label>Full name</label><input id="cname"></div>
  <div style="flex:1"><label>Email</label><input id="cemail"></div>
  <div><label>Phone</label><input id="cphone"></div></div>
  <label>Notes</label><textarea id="cnotes"></textarea><button class="btn" id="addClient">Add client</button></div>
  <div class="card" style="margin-top:1rem"><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th></tr></thead><tbody>
  ${data.clients.map(c=>`<tr><td>${c.full_name}</td><td>${c.email}</td><td>${c.phone}</td></tr>`).join('')}
  </tbody></table></div>`,'clients');
}

function calendar() {
  const data = db();
  const now = new Date();
  const y = now.getFullYear(), m = now.getMonth();
  const days = new Date(y, m + 1, 0).getDate();
  const dayBoxes = Array.from({length:days}, (_,i)=>{
    const d = new Date(y,m,i+1).toISOString().slice(0,10);
    const items = data.bookings.filter(b=>b.start_date===d).map(b=>`<div class="item" style="background:${statusColors[b.status]}">${b.status}</div>`).join('');
    return `<div class="day"><b>${i+1}</b>${items}</div>`;
  }).join('');
  return shell(`<h1>Calendar</h1><div class="calendar">${dayBoxes}</div>`,'calendar');
}

function settings() {
  if (!isAdmin()) return dashboard();
  const data = db();
  return shell(`<h1>Settings (Admin)</h1>
  <div class="card"><h3>User management</h3><table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th></th></tr></thead><tbody>
  ${data.users.map(u=>`<tr><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td><td><button data-del="${u.id}" class="btn secondary">Remove</button></td></tr>`).join('')}
  </tbody></table>
  <div class="row"><input id="uname" placeholder="Name"><input id="uemail" placeholder="Email"><input id="upass" placeholder="Password"><select id="urole"><option>Staff</option><option>Admin</option></select><button class="btn" id="addUser">Add User</button></div>
  </div>
  <div class="card" style="margin-top:1rem"><h3>Backup / export</h3><div class="row"><button class="btn" data-exp="bookings">Export bookings CSV</button><button class="btn" data-exp="clients">Export clients CSV</button></div></div>`,'settings');
}

function attachHandlers(page) {
  document.querySelectorAll('[data-nav]').forEach(b=>b.onclick=()=>{ if (b.dataset.nav==='logout') logout(); else render(b.dataset.nav); });
  if (page==='bookings') {
    addBook.onclick = () => {
      const d = db();
      const id = crypto.randomUUID();
      d.bookings.push({ id, client:clientSel.value, tour:tourSel.value, start_date:start.value, end_date:end.value, status:status.value, notes:notes.value });
      save(d);
      render('bookings');
    };
    document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>bookingDetails(b.dataset.open));
  }
  if (page==='clients') addClient.onclick = () => { const d=db(); d.clients.push({id:crypto.randomUUID(), full_name:cname.value, email:cemail.value, phone:cphone.value, notes:cnotes.value}); save(d); render('clients'); };
  if (page==='settings' && isAdmin()) {
    addUser.onclick = () => { const d=db(); d.users.push({id:crypto.randomUUID(), name:uname.value, email:uemail.value, password:upass.value, role:urole.value}); save(d); render('settings'); };
    document.querySelectorAll('[data-del]').forEach(b=>b.onclick=()=>{ const d=db(); d.users = d.users.filter(u=>u.id!==b.dataset.del); save(d); render('settings'); });
    document.querySelectorAll('[data-exp]').forEach(b=>b.onclick=()=>download(`${b.dataset.exp}.csv`, exportCSV(db()[b.dataset.exp])));
  }
}

function render(page='dashboard') {
  if (!requireAuth()) return loginView();
  if (page === 'dashboard') app.innerHTML = dashboard();
  if (page === 'bookings') app.innerHTML = bookings();
  if (page === 'clients') app.innerHTML = clients();
  if (page === 'calendar') app.innerHTML = calendar();
  if (page === 'settings') app.innerHTML = settings();
  attachHandlers(page);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (bc) bc.onmessage = () => render();
render();
