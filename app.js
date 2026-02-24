const DB_KEY = 'travelops-db-v2';
const SESSION_KEY = 'travelops-session';
const CHANNEL = 'travelops-sync';
const bc = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;

const statusColors = { Confirmed: '#22c55e', Pending: '#facc15', Cancelled: '#ef4444' };

const seed = {
  users: [
    { id: crypto.randomUUID(), name: 'Admin User', email: 'admin@travelops.local', password: 'admin123', role: 'Admin', deleted_at: null },
    { id: crypto.randomUUID(), name: 'Staff User', email: 'staff@travelops.local', password: 'staff123', role: 'Staff', deleted_at: null }
  ],
  clients: [
    { id: crypto.randomUUID(), full_name: 'Jane Doe', email: 'jane@example.com', phone: '+1 555-0100', notes: 'VIP traveler', deleted_at: null }
  ],
  tours: [
    { id: crypto.randomUUID(), tour_name: 'Bali Escape', duration: '5D/4N', route: 'Ubud - Kuta - Nusa Dua', template_itinerary: 'Day 1: Airport pickup\nDay 2: Ubud tour', deleted_at: null }
  ],
  hotels: [{ id: crypto.randomUUID(), name: 'Grand Bali Resort', city: 'Nusa Dua', deleted_at: null }],
  guides: [{ id: crypto.randomUUID(), name: 'Adi Wibowo', language: 'English', deleted_at: null }],
  drivers: [{ id: crypto.randomUUID(), name: 'Putu Santoso', phone: '+62 812-000-111', deleted_at: null }],
  bookings: [],
  confirmations: []
};

const state = {
  page: 'dashboard',
  bookingOpenId: null,
  bookingFilter: 'All',
  bookingShowDeleted: false,
  clientShowDeleted: false,
  editBookingId: null,
  editClientId: null
};

function db() {
  const raw = localStorage.getItem(DB_KEY);
  if (!raw) {
    localStorage.setItem(DB_KEY, JSON.stringify(seed));
    return structuredClone(seed);
  }
  return JSON.parse(raw);
}

function save(data) {
  localStorage.setItem(DB_KEY, JSON.stringify(data));
  if (bc) bc.postMessage('refresh');
}

function session() { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); }
function setSession(user) { localStorage.setItem(SESSION_KEY, JSON.stringify(user)); render('dashboard'); }
function logout() { localStorage.removeItem(SESSION_KEY); render(); }
function isAdmin() { return session()?.role === 'Admin'; }

function softDelete(list, id) { const row = list.find(x => x.id === id); if (row) row.deleted_at = new Date().toISOString(); }
function restoreRow(list, id) { const row = list.find(x => x.id === id); if (row) row.deleted_at = null; }

function exportCSV(rows) {
  const safe = rows || [];
  const headers = Object.keys(safe[0] || {});
  const body = safe.map(r => headers.map(h => JSON.stringify(r[h] ?? '')).join(',')).join('\n');
  return [headers.join(','), body].filter(Boolean).join('\n');
}
function download(name, text) {
  const blob = new Blob([text], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
}

function listOptions(items, label) {
  return items.filter(x => !x.deleted_at).map(x => `<option value="${x.id}">${x[label]}</option>`).join('');
}

function loginView() {
  app.innerHTML = `<div class="login-wrap"><div class="card"><h2>TravelOps Login</h2>
    <p class="notice">Private internal reservation management app.</p>
    <label>Email</label><input id="email" placeholder="you@company.com">
    <label>Password</label><input id="pass" type="password" placeholder="••••••••">
    <div class="row" style="margin-top:.8rem"><button class="btn" id="login">Login</button>
    <button class="btn secondary" id="google">Sign in with Google</button></div>
    <p class="notice">Demo admin: admin@travelops.local / admin123</p></div></div>`;

  login.onclick = () => {
    const data = db();
    const user = data.users.find(u => !u.deleted_at && u.email === email.value && u.password === pass.value);
    if (!user) return alert('Invalid credentials');
    setSession({ id: user.id, name: user.name, email: user.email, role: user.role });
  };

  google.onclick = () => {
    const user = db().users.find(u => !u.deleted_at && u.role === 'Admin');
    setSession({ id: user.id, name: user.name, email: user.email, role: user.role });
  };
}

function shell(content, page) {
  const nav = ['dashboard', 'bookings', 'calendar', 'clients', ...(isAdmin() ? ['settings'] : [])];
  return `<div class="layout"><aside class="sidebar"><div class="brand">TravelOps</div>
    <div class="notice">${session().name} (${session().role})</div>
    <div class="nav" style="margin-top:1rem">
    ${nav.map(n => `<button data-nav="${n}" class="${page === n ? 'active' : ''}">${n[0].toUpperCase() + n.slice(1)}</button>`).join('')}
    <button data-nav="logout">Logout</button></div></aside>
    <main class="main">${content}</main></div>`;
}

function dashboardView() {
  const data = db();
  const activeBookings = data.bookings.filter(b => !b.deleted_at);
  const total = activeBookings.length;
  const upcoming = activeBookings.filter(b => new Date(b.start_date) >= new Date()).length;
  const pending = activeBookings.filter(b => b.status === 'Pending').length;
  const confirmed = activeBookings.filter(b => b.status === 'Confirmed').length;
  return shell(`<h1>Dashboard</h1>
  <div class="row">
    <div class="card stat"><label>Total bookings</label><h2>${total}</h2></div>
    <div class="card stat"><label>Upcoming tours</label><h2>${upcoming}</h2></div>
    <div class="card stat"><label>Pending confirmations</label><h2>${pending}</h2></div>
    <div class="card stat"><label>Confirmed tours</label><h2>${confirmed}</h2></div>
  </div>
  <div class="card" style="margin-top:1rem"><h3>Quick actions</h3>
  <div class="row"><button class="btn" data-nav="bookings">Manage reservations</button>
  <button class="btn" data-nav="clients">Manage clients</button>
  <button class="btn" data-nav="calendar">Open calendar</button></div></div>`, 'dashboard');
}

function bookingsView() {
  const data = db();
  const src = data.bookings.filter(b => state.bookingShowDeleted ? !!b.deleted_at : !b.deleted_at);
  const filtered = src.filter(b => state.bookingFilter === 'All' ? true : b.status === state.bookingFilter);

  const rows = filtered.map(b => {
    const c = data.clients.find(x => x.id === b.client);
    const t = data.tours.find(x => x.id === b.tour);
    return `<tr>
      <td>${c?.full_name || '-'}</td>
      <td>${t?.tour_name || '-'}</td>
      <td>${b.start_date || '-'}</td>
      <td><span class="badge ${b.status}">${b.status}</span></td>
      <td>${b.deleted_at ? 'Deleted' : 'Active'}</td>
      <td>
        <button class="btn secondary" data-booking-open="${b.id}">Open</button>
        ${!b.deleted_at ? `<button class="btn secondary" data-booking-edit="${b.id}">Edit</button><button class="btn danger" data-booking-delete="${b.id}">Delete</button>` : `<button class="btn" data-booking-restore="${b.id}">Restore</button>`}
      </td></tr>`;
  }).join('');

  const edit = data.bookings.find(b => b.id === state.editBookingId && !b.deleted_at);

  return shell(`<h1>Reservations</h1>
    <div class="card">
      <h3>${edit ? 'Edit reservation' : 'Create reservation'}</h3>
      <div class="row">
        <div style="flex:1"><label>Client</label><select id="bClient">${listOptions(data.clients, 'full_name')}</select></div>
        <div style="flex:1"><label>Tour</label><select id="bTour">${listOptions(data.tours, 'tour_name')}</select></div>
        <div><label>Start date</label><input id="bStart" type="date" value="${edit?.start_date || ''}"></div>
        <div><label>End date</label><input id="bEnd" type="date" value="${edit?.end_date || ''}"></div>
        <div><label>Status</label><select id="bStatus"><option ${edit?.status==='Pending'?'selected':''}>Pending</option><option ${edit?.status==='Confirmed'?'selected':''}>Confirmed</option><option ${edit?.status==='Cancelled'?'selected':''}>Cancelled</option></select></div>
      </div>
      <div class="row" style="margin-top:.5rem">
        <div style="flex:1"><label>Hotel</label><select id="bHotel">${listOptions(data.hotels, 'name')}</select></div>
        <div style="flex:1"><label>Guide</label><select id="bGuide">${listOptions(data.guides, 'name')}</select></div>
        <div style="flex:1"><label>Driver</label><select id="bDriver">${listOptions(data.drivers, 'name')}</select></div>
      </div>
      <label>General notes</label><textarea id="bNotes">${edit?.notes || ''}</textarea>
      <label>Day-by-day itinerary (one line per day)</label><textarea id="bItinerary">${(edit?.itinerary_days || []).join('\n')}</textarea>
      <div class="row"><button class="btn" id="bookingSave">${edit ? 'Update' : 'Add'} reservation</button>${edit ? '<button class="btn secondary" id="bookingCancel">Cancel edit</button>' : ''}</div>
    </div>

    <div class="card" style="margin-top:1rem">
      <div class="row">
        <div><label>Status filter</label><select id="bookingFilter"><option>All</option><option>Pending</option><option>Confirmed</option><option>Cancelled</option></select></div>
        <div><label>Recycle bin view</label><input id="bookingDeletedToggle" type="checkbox" ${state.bookingShowDeleted ? 'checked' : ''}></div>
      </div>
      <table class="table"><thead><tr><th>Client</th><th>Tour</th><th>Start</th><th>Status</th><th>State</th><th>Actions</th></tr></thead><tbody>${rows || '<tr><td colspan="6">No reservations</td></tr>'}</tbody></table>
    </div>
    <div id="bookingDetails"></div>
  `, 'bookings');
}

function renderBookingDetails(id) {
  const data = db();
  const b = data.bookings.find(x => x.id === id);
  if (!b) return;
  let conf = data.confirmations.find(c => c.booking === id);
  if (!conf) {
    conf = { id: crypto.randomUUID(), booking: id, itinerary_confirmed: false, hotel_confirmed: false, driver_confirmed: false, transport_confirmed: false, city_guide_confirmed: false };
    data.confirmations.push(conf);
    save(data);
  }

  const client = data.clients.find(c => c.id === b.client);
  const tour = data.tours.find(t => t.id === b.tour);
  const hotel = data.hotels.find(h => h.id === b.hotel);
  const guide = data.guides.find(g => g.id === b.guide);
  const driver = data.drivers.find(d => d.id === b.driver);
  const checks = ['itinerary_confirmed', 'hotel_confirmed', 'driver_confirmed', 'transport_confirmed', 'city_guide_confirmed'];

  bookingDetails.innerHTML = `<div class="card" style="margin-top:1rem"><h3>Reservation details</h3>
    <p><b>Client:</b> ${client?.full_name || '-'}</p>
    <p><b>Tour:</b> ${tour?.tour_name || '-'}</p>
    <p><b>Hotel:</b> ${hotel?.name || '-'}</p>
    <p><b>Guide:</b> ${guide?.name || '-'}</p>
    <p><b>Driver:</b> ${driver?.name || '-'}</p>
    <p><b>Day-by-day itinerary:</b></p>
    <pre class="itinerary">${(b.itinerary_days || []).join('\n') || 'No itinerary yet'}</pre>
    <h4>Confirmation checklist</h4>
    ${checks.map(k => `<label><input type="checkbox" data-confirm-check="${k}" ${conf[k] ? 'checked' : ''}> ${k.replaceAll('_', ' ')}</label>`).join('')}
  </div>`;

  bookingDetails.querySelectorAll('[data-confirm-check]').forEach(el => {
    el.onchange = e => {
      const d = db();
      const row = d.confirmations.find(x => x.booking === id);
      row[e.target.dataset.confirmCheck] = e.target.checked;
      save(d);
    };
  });
}

function clientsView() {
  const data = db();
  const src = data.clients.filter(c => state.clientShowDeleted ? !!c.deleted_at : !c.deleted_at);
  const edit = data.clients.find(c => c.id === state.editClientId && !c.deleted_at);

  return shell(`<h1>Clients</h1>
  <div class="card"><h3>${edit ? 'Edit client' : 'Add client'}</h3>
    <div class="row"><div style="flex:1"><label>Full name</label><input id="cName" value="${edit?.full_name || ''}"></div>
    <div style="flex:1"><label>Email</label><input id="cEmail" value="${edit?.email || ''}"></div>
    <div><label>Phone</label><input id="cPhone" value="${edit?.phone || ''}"></div></div>
    <label>Notes</label><textarea id="cNotes">${edit?.notes || ''}</textarea>
    <div class="row"><button class="btn" id="clientSave">${edit ? 'Update' : 'Add'} client</button>${edit ? '<button class="btn secondary" id="clientCancel">Cancel edit</button>' : ''}</div>
  </div>

  <div class="card" style="margin-top:1rem">
    <label>Recycle bin view</label><input id="clientDeletedToggle" type="checkbox" ${state.clientShowDeleted ? 'checked' : ''}>
    <table class="table"><thead><tr><th>Name</th><th>Email</th><th>Phone</th><th>Actions</th></tr></thead><tbody>
    ${src.map(c => `<tr><td>${c.full_name}</td><td>${c.email}</td><td>${c.phone}</td><td>${!c.deleted_at ? `<button class="btn secondary" data-client-edit="${c.id}">Edit</button><button class="btn danger" data-client-delete="${c.id}">Delete</button>` : `<button class="btn" data-client-restore="${c.id}">Restore</button>`}</td></tr>`).join('') || '<tr><td colspan="4">No clients</td></tr>'}
    </tbody></table>
  </div>`, 'clients');
}

function calendarView() {
  const data = db();
  const activeBookings = data.bookings.filter(b => !b.deleted_at);
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const days = new Date(year, month + 1, 0).getDate();

  const dayBoxes = Array.from({ length: days }, (_, i) => {
    const d = new Date(year, month, i + 1).toISOString().slice(0, 10);
    const items = activeBookings.filter(b => b.start_date === d).map(b => `<div class="item" style="background:${statusColors[b.status]}">${b.status}</div>`).join('');
    return `<div class="day"><b>${i + 1}</b>${items}</div>`;
  }).join('');

  return shell(`<h1>Calendar</h1><div class="calendar">${dayBoxes}</div>`, 'calendar');
}

function settingsView() {
  if (!isAdmin()) return dashboardView();
  const data = db();
  return shell(`<h1>Settings (Admin)</h1>
    <div class="card"><h3>User management</h3>
      <table class="table"><thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Actions</th></tr></thead><tbody>
      ${data.users.filter(u => !u.deleted_at).map(u => `<tr><td>${u.name}</td><td>${u.email}</td><td>${u.role}</td><td><button class="btn danger" data-user-delete="${u.id}">Remove</button></td></tr>`).join('')}
      </tbody></table>
      <div class="row"><input id="uName" placeholder="Name"><input id="uEmail" placeholder="Email"><input id="uPass" placeholder="Password"><select id="uRole"><option>Staff</option><option>Admin</option></select><button class="btn" id="userAdd">Add User</button></div>
    </div>

    <div class="card" style="margin-top:1rem"><h3>Resources</h3>
      <div class="row">
        <input id="resourceType" list="resourceKinds" placeholder="hotel / guide / driver / tour">
        <datalist id="resourceKinds"><option value="hotel"><option value="guide"><option value="driver"><option value="tour"></datalist>
        <input id="resourceName" placeholder="Name">
        <input id="resourceMeta" placeholder="City / Language / Route">
        <button class="btn" id="resourceAdd">Add</button>
      </div>
      <p class="notice">Use this to keep hotels, guides, drivers, and tours current for reservations.</p>
    </div>

    <div class="card" style="margin-top:1rem"><h3>Backup / export</h3>
      <div class="row">
        <button class="btn" data-export="bookings">Export bookings</button>
        <button class="btn" data-export="clients">Export clients</button>
        <button class="btn" data-export="confirmations">Export confirmations</button>
      </div>
    </div>`, 'settings');
}

function attachHandlers(page) {
  document.querySelectorAll('[data-nav]').forEach(b => b.onclick = () => b.dataset.nav === 'logout' ? logout() : render(b.dataset.nav));

  if (page === 'bookings') {
    const data = db();
    if (state.editBookingId) {
      const e = data.bookings.find(x => x.id === state.editBookingId);
      if (e) {
        bClient.value = e.client;
        bTour.value = e.tour;
        bHotel.value = e.hotel || '';
        bGuide.value = e.guide || '';
        bDriver.value = e.driver || '';
      }
    }

    bookingFilter.value = state.bookingFilter;
    bookingFilter.onchange = () => { state.bookingFilter = bookingFilter.value; render('bookings'); };
    bookingDeletedToggle.onchange = () => { state.bookingShowDeleted = bookingDeletedToggle.checked; state.bookingOpenId = null; render('bookings'); };

    bookingSave.onclick = () => {
      const d = db();
      const payload = {
        client: bClient.value,
        tour: bTour.value,
        start_date: bStart.value,
        end_date: bEnd.value,
        status: bStatus.value,
        hotel: bHotel.value,
        guide: bGuide.value,
        driver: bDriver.value,
        notes: bNotes.value,
        itinerary_days: bItinerary.value.split('\n').map(x => x.trim()).filter(Boolean)
      };
      if (state.editBookingId) {
        Object.assign(d.bookings.find(b => b.id === state.editBookingId), payload);
      } else {
        d.bookings.push({ id: crypto.randomUUID(), deleted_at: null, ...payload });
      }
      state.editBookingId = null;
      save(d);
      render('bookings');
    };

    if (bookingCancel) bookingCancel.onclick = () => { state.editBookingId = null; render('bookings'); };

    document.querySelectorAll('[data-booking-open]').forEach(b => b.onclick = () => { state.bookingOpenId = b.dataset.bookingOpen; renderBookingDetails(state.bookingOpenId); });
    document.querySelectorAll('[data-booking-edit]').forEach(b => b.onclick = () => { state.editBookingId = b.dataset.bookingEdit; render('bookings'); });
    document.querySelectorAll('[data-booking-delete]').forEach(b => b.onclick = () => {
      const d = db();
      softDelete(d.bookings, b.dataset.bookingDelete);
      save(d);
      state.bookingOpenId = null;
      render('bookings');
    });
    document.querySelectorAll('[data-booking-restore]').forEach(b => b.onclick = () => {
      const d = db();
      restoreRow(d.bookings, b.dataset.bookingRestore);
      save(d);
      render('bookings');
    });

    if (state.bookingOpenId) renderBookingDetails(state.bookingOpenId);
  }

  if (page === 'clients') {
    clientDeletedToggle.onchange = () => { state.clientShowDeleted = clientDeletedToggle.checked; render('clients'); };
    clientSave.onclick = () => {
      const d = db();
      const payload = { full_name: cName.value, email: cEmail.value, phone: cPhone.value, notes: cNotes.value };
      if (state.editClientId) {
        Object.assign(d.clients.find(c => c.id === state.editClientId), payload);
      } else {
        d.clients.push({ id: crypto.randomUUID(), deleted_at: null, ...payload });
      }
      state.editClientId = null;
      save(d);
      render('clients');
    };
    if (clientCancel) clientCancel.onclick = () => { state.editClientId = null; render('clients'); };

    document.querySelectorAll('[data-client-edit]').forEach(b => b.onclick = () => { state.editClientId = b.dataset.clientEdit; render('clients'); });
    document.querySelectorAll('[data-client-delete]').forEach(b => b.onclick = () => { const d = db(); softDelete(d.clients, b.dataset.clientDelete); save(d); render('clients'); });
    document.querySelectorAll('[data-client-restore]').forEach(b => b.onclick = () => { const d = db(); restoreRow(d.clients, b.dataset.clientRestore); save(d); render('clients'); });
  }

  if (page === 'settings' && isAdmin()) {
    userAdd.onclick = () => {
      const d = db();
      d.users.push({ id: crypto.randomUUID(), name: uName.value, email: uEmail.value, password: uPass.value, role: uRole.value, deleted_at: null });
      save(d);
      render('settings');
    };
    document.querySelectorAll('[data-user-delete]').forEach(b => b.onclick = () => {
      const d = db();
      softDelete(d.users, b.dataset.userDelete);
      save(d);
      render('settings');
    });

    resourceAdd.onclick = () => {
      const kind = resourceType.value.trim().toLowerCase();
      const d = db();
      if (kind === 'hotel') d.hotels.push({ id: crypto.randomUUID(), name: resourceName.value, city: resourceMeta.value, deleted_at: null });
      if (kind === 'guide') d.guides.push({ id: crypto.randomUUID(), name: resourceName.value, language: resourceMeta.value, deleted_at: null });
      if (kind === 'driver') d.drivers.push({ id: crypto.randomUUID(), name: resourceName.value, phone: resourceMeta.value, deleted_at: null });
      if (kind === 'tour') d.tours.push({ id: crypto.randomUUID(), tour_name: resourceName.value, duration: 'TBD', route: resourceMeta.value, template_itinerary: '', deleted_at: null });
      save(d);
      render('settings');
    };

    document.querySelectorAll('[data-export]').forEach(b => b.onclick = () => download(`${b.dataset.export}.csv`, exportCSV(db()[b.dataset.export])));
  }
}

function render(page = state.page || 'dashboard') {
  state.page = page;
  if (!session()) return loginView();

  if (page === 'dashboard') app.innerHTML = dashboardView();
  if (page === 'bookings') app.innerHTML = bookingsView();
  if (page === 'clients') app.innerHTML = clientsView();
  if (page === 'calendar') app.innerHTML = calendarView();
  if (page === 'settings') app.innerHTML = settingsView();

  attachHandlers(page);
}

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if (bc) bc.onmessage = () => render(state.page);
render();
