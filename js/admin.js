/* CV Motors Ltd: admin page for adding, editing and removing car adverts.
   Data lives in Supabase (see supabase/schema.sql). The database rules decide
   who may change anything; this page only offers the buttons. */
const { createClient } = window.supabase; // loaded by admin.html

const cfg = window.CVM_CONFIG || {};
const BUCKET = 'vehicle-photos';
const MAX_SIDE = 1600;      // longest side of an uploaded photo, in pixels
const JPEG_QUALITY = 0.82;
const MIN_PASSWORD = 10;

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const views = ['view-signin', 'view-newpass', 'view-changepass', 'view-denied', 'view-list', 'view-edit'];
const notice = $('#notice');
let noticeTimer;

function showView(id) {
  views.forEach((v) => { $('#' + v).hidden = v !== id; });
  window.scrollTo(0, 0);
}

function say(text, kind = 'ok') {
  clearTimeout(noticeTimer);
  notice.textContent = text;
  notice.className = 'notice notice--' + kind;
  notice.hidden = !text;
  if (text && kind === 'ok') noticeTimer = setTimeout(() => { notice.hidden = true; }, 6000);
}

if (!cfg.supabaseUrl || !cfg.supabaseKey) {
  say('This page is not connected to the database yet: fill in js/config.js.', 'error');
  throw new Error('Missing Supabase settings');
}

const sb = createClient(cfg.supabaseUrl, cfg.supabaseKey);

/* ---------- Helpers ---------- */

function formatReg(value) {
  const v = String(value || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (/^[A-Z]{2}\d{2}[A-Z]{3}$/.test(v)) return v.slice(0, 4) + ' ' + v.slice(4);
  return v;
}

function photoUrl(path) {
  return sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

function thumbFor(car) {
  if (car.photos && car.photos.length) return photoUrl(car.photos[0]);
  if (car.video_id) return 'https://i.ytimg.com/vi/' + encodeURIComponent(car.video_id) + '/mqdefault.jpg';
  return '';
}

// Accepts a YouTube link in any common form, or the bare 11-character id
function youtubeId(text) {
  const t = String(text || '').trim();
  if (!t) return '';
  if (/^[\w-]{11}$/.test(t)) return t;
  const m = t.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([\w-]{11})/);
  return m ? m[1] : null;
}

function numberOrNull(value) {
  const v = String(value ?? '').replace(/[,£\s]/g, '');
  return v === '' ? null : Math.round(Number(v));
}

function nullIfBlank(value) {
  const v = String(value ?? '').trim();
  return v === '' ? null : v;
}

const statusLabel = { for_sale: 'For sale', reserved: 'Reserved', sold: 'Sold', draft: 'Draft' };

/* ---------- Signing in ---------- */

let recovering = false;

sb.auth.onAuthStateChange((event, session) => {
  // Run outside the callback: Supabase asks not to make calls from inside it
  setTimeout(() => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true;
      showView('view-newpass');
      $('#np-password').focus();
      return;
    }
    if (['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(event)) route(session);
  }, 0);
});

let routedUser = null;

async function route(session) {
  if (recovering) return;
  $('#sign-out').hidden = !session;
  if (!session) $('#change-pass').hidden = true;
  if (!session) {
    routedUser = null;
    showView('view-signin');
    return;
  }
  if (routedUser === session.user.id) return; // already showing this person's cars
  routedUser = session.user.id;
  const { data: isAdmin, error, status } = await sb.rpc('is_admin');
  if (error) {
    routedUser = null;
    if (status === 401) {
      await sb.auth.signOut({ scope: 'local' });
      showView('view-signin');
      say('Your sign-in has expired. Please sign in again.', 'error');
    } else {
      say('Could not reach the car list. Check your internet connection and refresh the page.', 'error');
    }
    return;
  }
  if (!isAdmin) { showView('view-denied'); return; }
  $('#change-pass').hidden = false;
  await loadCars();
  showView('view-list');
}

$('#signin-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#si-email').value.trim();
  const password = $('#si-password').value;
  if (!email || !password) { say('Enter your email and password.', 'error'); return; }
  const button = $('button[type="submit"]', e.target);
  button.disabled = true;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  button.disabled = false;
  if (error) say(error.message === 'Invalid login credentials' ? 'That email and password do not match. Try again, or reset your password.' : error.message, 'error');
  else { say(''); $('#si-password').value = ''; }
});

$('#forgot').addEventListener('click', async () => {
  const email = $('#si-email').value.trim();
  if (!email) { say('Type your email in the box above first, then press “Forgotten your password?” again.', 'error'); $('#si-email').focus(); return; }
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) say(error.message, 'error');
  else say('If that email has a login, a reset link is on its way. Open it on this device.');
});

$('#newpass-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const password = $('#np-password').value;
  if (password.length < MIN_PASSWORD) { say('Use at least ' + MIN_PASSWORD + ' characters.', 'error'); return; }
  const { error } = await sb.auth.updateUser({ password });
  if (error) { say(error.message, 'error'); return; }
  recovering = false;
  $('#np-password').value = '';
  say('Password saved.');
  routedUser = null;
  route((await sb.auth.getSession()).data.session);
});

$('#change-pass').addEventListener('click', async () => {
  await discardUnsavedPhotos();
  const { data } = await sb.auth.getSession();
  $('#changepass-form').reset();
  $('#cp-user').value = data.session ? data.session.user.email : '';
  say('');
  showView('view-changepass');
  $('#cp-current').focus();
});

$('#cp-cancel').addEventListener('click', () => {
  $('#changepass-form').reset();
  say('');
  showView('view-list');
});

$('#changepass-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = $('#cp-user').value;
  const current = $('#cp-current').value;
  const next = $('#cp-new').value;
  const bad = (text, id) => { say(text, 'error'); $(id).focus(); };
  if (!current) return bad('Enter your current password.', '#cp-current');
  if (next.length < MIN_PASSWORD) return bad('Use at least ' + MIN_PASSWORD + ' characters for the new password.', '#cp-new');
  if (next === current) return bad('The new password is the same as the current one.', '#cp-new');
  if (next !== $('#cp-again').value) return bad('The two new passwords do not match.', '#cp-again');

  const submit = $('button[type="submit"]', e.target);
  submit.disabled = true;
  try {
    // Ask for the current password first, so an unlocked phone is not enough to take over the login
    const check = await sb.auth.signInWithPassword({ email, password: current });
    if (check.error) {
      return bad(check.error.message === 'Invalid login credentials' ? 'Your current password is not right.' : check.error.message, '#cp-current');
    }
    const { error } = await sb.auth.updateUser({ password: next });
    if (error) return bad(error.message, '#cp-new');
    const others = await sb.auth.signOut({ scope: 'others' });
    e.target.reset();
    showView('view-list');
    say(others.error ? 'Password changed, but other devices could not be signed out.' : 'Password changed. Other devices have been signed out.');
  } finally {
    submit.disabled = false;
  }
});

$('#sign-out').addEventListener('click', async () => {
  await discardUnsavedPhotos();
  await sb.auth.signOut();
  say('Signed out.');
});

/* ---------- The list of cars ---------- */

let cars = [];
let tab = 'live';
const tabTest = {
  live: (c) => c.status === 'for_sale' || c.status === 'reserved',
  sold: (c) => c.status === 'sold',
  draft: (c) => c.status === 'draft'
};

async function loadCars() {
  const { data, error } = await sb.from('vehicles').select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false });
  if (error) { say('Could not load the cars: ' + error.message, 'error'); return; }
  cars = data;
  renderList();
}

function renderList() {
  $$('.tab').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.show === tab));
    $('.count', b).textContent = '(' + cars.filter(tabTest[b.dataset.show]).length + ')';
  });
  const shown = cars.filter(tabTest[tab]);
  const list = $('#stock-rows');
  list.replaceChildren(...shown.map((car, i) => stockRow(car, i, shown.length)));
  const empty = $('#list-empty');
  empty.hidden = shown.length > 0;
  empty.textContent = { live: 'No cars on the website. Press “+ Add a car” to add one.', sold: 'No sold cars yet.', draft: 'No drafts.' }[tab];
}

function button(text, action, extra = {}) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'btn btn--small ' + (extra.className || 'btn--outline');
  b.textContent = text;
  b.dataset.action = action;
  if (extra.label) b.setAttribute('aria-label', extra.label);
  if (extra.disabled) b.disabled = true;
  return b;
}

function stockRow(car, index, count) {
  const li = document.createElement('li');
  li.className = 'stock-row';
  li.dataset.id = car.id;
  const name = (car.year ? car.year + ' ' : '') + car.title;

  const thumb = document.createElement('div');
  thumb.className = 'stock-row__thumb';
  const src = thumbFor(car);
  if (src) {
    const img = document.createElement('img');
    img.src = src; img.alt = ''; img.loading = 'lazy';
    thumb.appendChild(img);
  } else {
    thumb.textContent = 'No photo';
  }

  const info = document.createElement('div');
  info.className = 'stock-row__info';
  const h = document.createElement('h2');
  h.className = 'stock-row__name';
  h.textContent = name;
  const meta = document.createElement('p');
  meta.className = 'stock-row__meta';
  if (car.reg) {
    const plate = document.createElement('span');
    plate.className = 'plate';
    plate.textContent = car.reg;
    meta.appendChild(plate);
  }
  const pill = document.createElement('span');
  pill.className = 'pill pill--' + car.status;
  pill.textContent = statusLabel[car.status];
  meta.appendChild(pill);
  const price = document.createElement('span');
  price.className = 'stock-row__price';
  price.textContent = car.price != null ? '£' + car.price.toLocaleString('en-GB') : 'No price';
  meta.appendChild(price);
  const photos = document.createElement('span');
  photos.textContent = (car.photos || []).length + ' photo' + ((car.photos || []).length === 1 ? '' : 's');
  meta.appendChild(photos);
  info.append(h, meta);

  const actions = document.createElement('div');
  actions.className = 'stock-row__actions';
  actions.appendChild(button('Edit', 'edit', { className: 'btn--primary', label: 'Edit the ' + name }));
  if (tab === 'live') {
    actions.appendChild(button('Sold', 'sold', { label: 'Mark the ' + name + ' as sold' }));
    actions.appendChild(button('↑', 'up', { label: 'Move the ' + name + ' up', disabled: index === 0 }));
    actions.appendChild(button('↓', 'down', { label: 'Move the ' + name + ' down', disabled: index === count - 1 }));
  } else {
    actions.appendChild(button('Put on website', 'relist', { label: 'Put the ' + name + ' back on the website' }));
  }
  actions.appendChild(button('Delete', 'delete', { className: 'btn--danger', label: 'Delete the ' + name }));

  li.append(thumb, info, actions);
  return li;
}

$$('.tab').forEach((b) => b.addEventListener('click', () => { tab = b.dataset.show; renderList(); }));

$('#stock-rows').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-action]');
  if (!b) return;
  const car = cars.find((c) => c.id === b.closest('.stock-row').dataset.id);
  if (!car) return;
  const name = (car.year ? car.year + ' ' : '') + car.title;

  if (b.dataset.action === 'edit') { openEditor(car); return; }

  if (b.dataset.action === 'sold' || b.dataset.action === 'relist') {
    const status = b.dataset.action === 'sold' ? 'sold' : 'for_sale';
    const patch = { status };
    if (status === 'for_sale') patch.sort_order = topSortOrder();
    const { error } = await sb.from('vehicles').update(patch).eq('id', car.id);
    if (error) { say('Could not update the car: ' + error.message, 'error'); return; }
    say(status === 'sold' ? name + ' marked as sold and hidden from the website.' : name + ' is back on the website.');
    await loadCars();
    return;
  }

  if (b.dataset.action === 'up' || b.dataset.action === 'down') {
    const live = cars.filter(tabTest.live);
    const i = live.indexOf(car);
    const j = b.dataset.action === 'up' ? i - 1 : i + 1;
    if (j < 0 || j >= live.length) return;
    [live[i], live[j]] = [live[j], live[i]];
    const changes = live
      .map((c, k) => ({ id: c.id, sort_order: k + 1, old: c.sort_order }))
      .filter((c) => c.sort_order !== c.old);
    for (const c of changes) {
      const { error } = await sb.from('vehicles').update({ sort_order: c.sort_order }).eq('id', c.id);
      if (error) { say('Could not change the order: ' + error.message, 'error'); break; }
    }
    await loadCars();
    const again = $('#stock-rows [data-id="' + car.id + '"] [data-action="' + b.dataset.action + '"]');
    if (again && !again.disabled) again.focus();
    return;
  }

  if (b.dataset.action === 'delete') {
    if (!confirm('Delete the ' + name + ' and its photos? This cannot be undone.\n\nTip: if it has just sold, press “Sold” instead to keep a record.')) return;
    const { error } = await sb.from('vehicles').delete().eq('id', car.id);
    if (error) { say('Could not delete the car: ' + error.message, 'error'); return; }
    if (car.photos && car.photos.length) await sb.storage.from(BUCKET).remove(car.photos);
    say(name + ' deleted.');
    await loadCars();
  }
});

function topSortOrder() {
  const live = cars.filter(tabTest.live);
  return live.length ? Math.min(...live.map((c) => c.sort_order)) - 1 : 0;
}

/* ---------- Add or edit a car ---------- */

const form = $('#car-form');
let editing = null;      // the car being edited, or null for a new one
let editId = null;       // id used for the photo folder
let photos = [];         // photo paths, in display order
let uploadedNow = [];    // uploaded since the form opened (removed again if not saved)
let removedPhotos = [];  // saved photos to delete once the car is saved

$('#add-car').addEventListener('click', () => openEditor(null));
$$('[data-back]').forEach((b) => b.addEventListener('click', async () => {
  await discardUnsavedPhotos();
  showView('view-list');
}));

function openEditor(car) {
  editing = car;
  editId = car ? car.id : crypto.randomUUID();
  photos = car ? [...(car.photos || [])] : [];
  uploadedNow = [];
  removedPhotos = [];
  form.reset();
  $$('.error', form).forEach((p) => { p.textContent = ''; });
  $$('[aria-invalid]', form).forEach((i) => i.removeAttribute('aria-invalid'));
  $('#upload-status').textContent = '';
  $('#edit-title').textContent = car ? 'Edit ' + (car.year ? car.year + ' ' : '') + car.title : 'Add a car';

  if (car) {
    const f = form.elements;
    f.title.value = car.title || '';
    f.reg.value = car.reg || '';
    f.variant.value = car.variant || '';
    f.year.value = car.year ?? '';
    f.mileage.value = car.mileage ?? '';
    f.price.value = car.price ?? '';
    f.colour.value = car.colour || '';
    f.fuel.value = car.fuel || '';
    f.body.value = car.body || 'other';
    f.transmission.value = car.transmission || 'manual';
    f.gears.value = car.gears ?? '';
    f.seats.value = car.seats ?? '';
    f.description.value = car.description || '';
    f.video.value = car.video_id ? 'https://www.youtube.com/watch?v=' + car.video_id : '';
    f.video_duration.value = car.video_duration || '';
    f.status.value = car.status;
    const preset = $$('input[name="tag"]', form).map((i) => i.value);
    $$('input[name="tag"]', form).forEach((i) => { i.checked = (car.tags || []).includes(i.value); });
    f.tags_other.value = (car.tags || []).filter((t) => !preset.includes(t)).join(', ');
  }
  renderPhotos();
  showView('view-edit');
  $('#f-title').focus();
}

$('#f-reg').addEventListener('blur', (e) => { e.target.value = formatReg(e.target.value); });

function renderPhotos() {
  const grid = $('#photo-grid');
  grid.replaceChildren(...photos.map((path, i) => {
    const li = document.createElement('li');
    li.className = 'photo';
    const img = document.createElement('img');
    img.src = photoUrl(path);
    img.alt = 'Photo ' + (i + 1);
    li.appendChild(img);
    if (i === 0) {
      const main = document.createElement('span');
      main.className = 'photo__main';
      main.textContent = 'Main photo';
      li.appendChild(main);
    }
    const bar = document.createElement('div');
    bar.className = 'photo__bar';
    const mk = (text, act, label, disabled) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = text; b.dataset.photo = act; b.dataset.index = i;
      b.setAttribute('aria-label', label); b.disabled = !!disabled;
      return b;
    };
    bar.append(
      mk('←', 'left', 'Move photo ' + (i + 1) + ' earlier', i === 0),
      mk('Remove', 'remove', 'Remove photo ' + (i + 1)),
      mk('→', 'right', 'Move photo ' + (i + 1) + ' later', i === photos.length - 1)
    );
    li.appendChild(bar);
    return li;
  }));
}

$('#photo-grid').addEventListener('click', async (e) => {
  const b = e.target.closest('button[data-photo]');
  if (!b) return;
  const i = Number(b.dataset.index);
  if (b.dataset.photo === 'left' && i > 0) [photos[i - 1], photos[i]] = [photos[i], photos[i - 1]];
  if (b.dataset.photo === 'right' && i < photos.length - 1) [photos[i + 1], photos[i]] = [photos[i], photos[i + 1]];
  if (b.dataset.photo === 'remove') {
    const [path] = photos.splice(i, 1);
    if (uploadedNow.includes(path)) {
      uploadedNow = uploadedNow.filter((p) => p !== path);
      await sb.storage.from(BUCKET).remove([path]);
    } else {
      removedPhotos.push(path);
    }
  }
  renderPhotos();
});

async function loadImage(file) {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch (err) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

async function shrink(file) {
  const img = await loadImage(file);
  const w = img.width, h = img.height;
  const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  if (img.close) img.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not read the photo'))), 'image/jpeg', JPEG_QUALITY);
  });
}

$('#f-photos').addEventListener('change', async (e) => {
  const files = [...e.target.files];
  e.target.value = '';
  if (!files.length) return;
  const status = $('#upload-status');
  const saveBtn = $('#save-car');
  saveBtn.disabled = true;
  let done = 0, failed = 0;
  for (const file of files) {
    status.textContent = 'Uploading photo ' + (done + failed + 1) + ' of ' + files.length + '…';
    try {
      const blob = await shrink(file);
      const path = editId + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
      if (error) throw error;
      photos.push(path);
      uploadedNow.push(path);
      done += 1;
      renderPhotos();
    } catch (err) {
      failed += 1;
    }
  }
  saveBtn.disabled = false;
  status.textContent = (done ? done + ' photo' + (done === 1 ? '' : 's') + ' added.' : '') +
    (failed ? ' ' + failed + ' could not be uploaded: try a JPEG or PNG photo.' : '') +
    (done ? ' Press “Save car” to keep them.' : '');
});

async function discardUnsavedPhotos() {
  if (uploadedNow.length) await sb.storage.from(BUCKET).remove(uploadedNow);
  uploadedNow = [];
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = form.elements;
  let firstBad = null;
  const fail = (input, message) => {
    $('#' + input.id + '-error').textContent = message;
    input.setAttribute('aria-invalid', 'true');
    firstBad = firstBad || input;
  };
  $$('.error', form).forEach((p) => { p.textContent = ''; });
  $$('[aria-invalid]', form).forEach((i) => i.removeAttribute('aria-invalid'));

  if (!f.title.value.trim()) fail(f.title, 'Enter the make and model');
  const videoId = youtubeId(f.video.value);
  if (videoId === null) fail(f.video, 'That does not look like a YouTube link');
  if (firstBad) { firstBad.focus(); return; }

  const preset = $$('input[name="tag"]:checked', form).map((i) => i.value);
  const extra = f.tags_other.value.split(',').map((t) => t.trim()).filter(Boolean);
  const record = {
    title: f.title.value.trim(),
    reg: nullIfBlank(formatReg(f.reg.value)),
    variant: nullIfBlank(f.variant.value),
    year: numberOrNull(f.year.value),
    mileage: numberOrNull(f.mileage.value),
    price: numberOrNull(f.price.value),
    colour: nullIfBlank(f.colour.value),
    fuel: nullIfBlank(f.fuel.value),
    body: f.body.value,
    transmission: f.transmission.value,
    gears: numberOrNull(f.gears.value),
    seats: numberOrNull(f.seats.value),
    tags: [...new Set([...preset, ...extra])],
    description: nullIfBlank(f.description.value),
    video_id: videoId || null,
    video_duration: nullIfBlank(f.video_duration.value),
    status: f.status.value,
    photos
  };

  const saveBtn = $('#save-car');
  saveBtn.disabled = true;
  let error;
  if (editing) {
    const wasLive = tabTest.live(editing);
    if (!wasLive && tabTest.live(record)) record.sort_order = topSortOrder();
    ({ error } = await sb.from('vehicles').update(record).eq('id', editing.id));
  } else {
    record.id = editId;
    record.sort_order = topSortOrder();
    ({ error } = await sb.from('vehicles').insert(record));
  }
  saveBtn.disabled = false;
  if (error) { say('Could not save the car: ' + error.message, 'error'); return; }

  if (removedPhotos.length) await sb.storage.from(BUCKET).remove(removedPhotos);
  uploadedNow = [];
  removedPhotos = [];
  say(record.title + ' saved.' + (tabTest.live(record) ? ' It is on the website now.' : ''));
  tab = tabTest.live(record) ? 'live' : record.status;
  await loadCars();
  showView('view-list');
});
