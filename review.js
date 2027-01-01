'use strict';

const el = id => document.getElementById(id);
const schema = 'charuco-annotations-v1';
const frames = new Map();
const history = [];
const canvas = el('photo');
const ctx = canvas.getContext('2d');
const picker = el('frame');
let selected = 0;
const current = () => frames.get(picker.value);
const notice = message => { el('notice').textContent = message; };

function addFrame(name, image, size, modified) {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const key = JSON.stringify([name, width, height, size, modified]);
  if (!frames.has(key)) {
    frames.set(key, { name, width, height, image, ids: {}, reviewed: false });
    picker.add(new Option(name, key));
  }
  return key;
}

function draw() {
  const frame = current();
  if (!frame) return;
  canvas.width = frame.width;
  canvas.height = frame.height;
  canvas.style.width = (frame.width * Number(el('zoom').value)) + 'px';
  ctx.drawImage(frame.image, 0, 0);
  ctx.strokeStyle = ctx.fillStyle = '#00ffff';
  ctx.lineWidth = 2;
  ctx.font = '16px sans-serif';
  for (const [id, point] of Object.entries(frame.ids)) {
    if (point.status !== 'visible') continue;
    ctx.beginPath();
    ctx.arc(point.x + .5, point.y + .5, 6, 0, 2 * Math.PI);
    ctx.stroke();
    ctx.fillText(id, point.x + 7, point.y - 4);
  }
  for (const button of el('ids').children) {
    const id = Number(button.textContent);
    button.setAttribute('aria-pressed', String(id === selected));
    button.className = frame.ids[id]?.status || '';
  }
  const count = Object.keys(frame.ids).length;
  el('current').textContent = 'ID ' + selected + ' · ' + (frame.ids[selected]?.status || 'unmarked');
  el('count').textContent = count + '/36 classified';
  el('signed').disabled = count !== 36;
  el('signed').checked = frame.reviewed;
  el('undo').disabled = !history.length;
}

function snapshot(keys) {
  history.push({ key: picker.value, selected, records: keys.map(key => {
    const { ids, reviewed } = frames.get(key);
    return [key, { ids: structuredClone(ids), reviewed }];
  }) });
  if (history.length > 100) history.shift();
}

function mark(point) {
  if (!current()) return;
  snapshot([picker.value]);
  if (point) current().ids[selected] = point;
  else delete current().ids[selected];
  current().reviewed = false;
  draw();
}

function validateRecord(record, frame) {
  const ids = record?.ids;
  if (!ids || typeof ids !== 'object' || Array.isArray(ids) || typeof record.reviewed !== 'boolean')
    throw Error('Invalid image record.');
  const clean = {};
  for (const [id, point] of Object.entries(ids)) {
    if (!/^(?:[0-9]|[12][0-9]|3[0-5])$/.test(id)) throw Error('Invalid intersection ID.');
    const status = point?.status;
    if (status === 'visible') {
      const { x, y } = point;
      if (![x,y].every(Number.isFinite) || x < 0 || y < 0 || x > frame.width-1 || y > frame.height-1)
        throw Error('Point outside image.');
      clean[id] = { status, x, y };
    } else if (status === 'absent' || status === 'uncertain') clean[id] = { status };
    else throw Error('Invalid corner status.');
  }
  if (record.reviewed && Object.keys(clean).length !== 36) throw Error('Incomplete reviewed image.');
  return { ids: clean, reviewed: record.reviewed };
}

for (let id = 0; id < 36; id++) {
  const button = document.createElement('button');
  button.textContent = id;
  button.onclick = () => { selected = id; draw(); };
  el('ids').append(button);
}
canvas.onclick = event => {
  if (!current()) return;
  const rect = canvas.getBoundingClientRect();
  const pixel = (offset, extent, pixels) => Math.max(0, Math.min(pixels-1, offset * pixels / extent - .5));
  mark({ status: 'visible', x: pixel(event.clientX-rect.left, rect.width, canvas.width),
    y: pixel(event.clientY-rect.top, rect.height, canvas.height) });
};
for (const status of ['absent','uncertain']) el(status).onclick = () => mark({ status });
el('clear').onclick = () => mark(null);
el('signed').onchange = () => {
  if (!current()) return;
  snapshot([picker.value]);
  current().reviewed = el('signed').checked;
  draw();
};
el('undo').onclick = () => {
  const edit = history.pop();
  if (!edit) return;
  for (const [key, record] of edit.records) Object.assign(frames.get(key), record);
  picker.value = edit.key;
  selected = edit.selected;
  draw();
};
picker.onchange = el('zoom').onchange = draw;

async function decode(url) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return image;
}

el('files').onchange = async event => {
  const files = Array.from(event.target.files);
  event.target.value = '';
  let first, failures = [];
  for (const file of files) {
    const url = URL.createObjectURL(file);
    try {
      const key = addFrame(file.name, await decode(url), file.size, file.lastModified);
      first ??= key;
    } catch { failures.push(file.name); }
    finally { URL.revokeObjectURL(url); }
  }
  if (first) picker.value = first;
  notice(failures.length ? 'Could not read: ' + failures.join(', ') : '');
  draw();
};

el('save').onclick = () => {
  const records = Object.fromEntries(Array.from(frames, ([key, { ids, reviewed }]) => [key, { ids, reviewed }]));
  const blob = new Blob([JSON.stringify({ schema, frames: records }, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'annotations.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
el('load').onchange = async event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try {
    const data = JSON.parse(await file.text());
    if (data?.schema !== schema || !data.frames || typeof data.frames !== 'object' || Array.isArray(data.frames))
      throw Error('Invalid annotation format.');
    const updates = Object.entries(data.frames).map(([key, record]) => {
      if (!frames.has(key)) throw Error('Load the original images before importing this file.');
      return [key, validateRecord(record, frames.get(key))];
    });
    snapshot(updates.map(([key]) => key));
    for (const [key, record] of updates) Object.assign(frames.get(key), record);
    draw();
    notice('Imported annotations.');
  } catch (error) { notice(error.message); }
};
decode('assets/example.png').then(image => {
  addFrame('Synthetic example', image, null, null);
  draw();
}).catch(() => notice('Example unavailable. Add a local image to begin.'));
