'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file => fs.readFileSync(path.join(__dirname, file));

test('bundled assets match the reference and example dimensions', () => {
  for (const [name, w, h] of [['board',700,700], ['example',900,680]]) {
    const png = read('assets/' + name + '.png');
    assert.equal(png.toString('ascii',1,4), 'PNG');
    assert.equal(png.readUInt32BE(16), w);
    assert.equal(png.readUInt32BE(20), h);
  }
});

test('annotate local images, sign off, undo and round-trip JSON', async () => {
  const noop = () => {};
  const context = new Proxy({}, { get: () => noop });
  function element() {
    return { children: [], value: '', style: {}, setAttribute: noop, click: noop,
      append(b) { this.children.push(b); },
      add(o) { this.append(o); if (!this.value) this.value = o.value; },
      getContext: () => context,
      getBoundingClientRect: () => ({ left: 10, top: 5, width: 320, height: 240 }) };
  }
  const nodes = Object.fromEntries([...read('index.html').toString().matchAll(/id="([^"]+)"/g)]
    .map(match => [match[1], element()]));
  nodes.zoom.value = '.75';
  let download;
  const url = { createObjectURL(file) { if (file instanceof Blob) download = file; return 'blob:test'; },
    revokeObjectURL: noop };
  class Image {
    async decode() {
      [this.naturalWidth, this.naturalHeight] = this.src.startsWith('assets/') ? [900,680] : [640,480];
    }
  }
  vm.runInNewContext(read('review.js').toString(), {
    document: { getElementById: id => nodes[id], createElement: element }, URL: url, Image, Blob,
    Option: class { constructor(name, value) { this.value = value; } }, setTimeout: noop, structuredClone
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(nodes.frame.children.length, 1);
  assert.equal(nodes.ids.children.length, 36);
  const choose = (input, files) => nodes[input].onchange({ target: { files } });
  await choose('files', [{ name: 'sample.png', size: 1000, lastModified: 100 }]);
  assert.equal(nodes.frame.children.length, 2);
  const key = nodes.frame.value;
  const exported = async () => { nodes.save.onclick(); return JSON.parse(await download.text()); };
  const imported = data => choose('load', [{ text: async () => JSON.stringify(data) }]);
  nodes.photo.onclick({ clientX: 60.25, clientY: 105.25 });
  nodes.uncertain.onclick();
  nodes.undo.onclick();
  assert.deepEqual((await exported()).frames[key].ids[0], { status: 'visible', x: 100, y: 200 });
  nodes.zoom.value = '2';
  nodes.zoom.onchange();
  assert.equal(nodes.photo.style.width, '1280px');
  for (const button of nodes.ids.children.slice(1)) { button.onclick(); nodes.absent.onclick(); }
  assert.equal(nodes.signed.disabled, false);
  nodes.signed.checked = true;
  nodes.signed.onchange();
  const backup = await exported();
  nodes.clear.onclick();
  assert.equal(nodes.signed.checked, false);
  assert.equal(nodes.signed.disabled, true);
  const partial = await exported();
  await imported(backup);
  assert.deepEqual(await exported(), backup);
  nodes.undo.onclick();
  assert.deepEqual(await exported(), partial);
  backup.frames[key].ids[0].x = 640;
  await imported(backup);
  assert.match(nodes.notice.textContent, /outside image/);
  assert.deepEqual(await exported(), partial);
});
