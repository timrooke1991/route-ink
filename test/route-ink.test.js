'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const zlib = require('node:zlib');
const { JSDOM } = require('jsdom');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');

// Loads the real page and runs its inline script, so tests exercise the shipped file.
function loadPage() {
  return new JSDOM(html, { runScripts: 'dangerously', url: 'https://route-ink.test/' });
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 50));

const gpx = (body) => `<?xml version="1.0"?><gpx version="1.1" creator="test">${body}</gpx>`;
const track = (...points) => `<trk><trkseg>${points.map(([lon, lat]) => `<trkpt lat="${lat}" lon="${lon}"/>`).join('')}</trkseg></trk>`;

function readU32(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

/* ---------- Initial state ---------- */

test('initial page previews the example route', () => {
  const { document } = loadPage().window;
  assert.equal(document.getElementById('name').textContent, 'Example route');
  assert.equal(document.getElementById('save').textContent, 'Save example PNG');
  assert.equal(document.getElementById('pick').hidden, true);
  assert.equal(document.getElementById('batch').hidden, true);
  assert.ok(document.querySelector('#stage svg'));
  assert.equal(document.getElementById('hex').textContent, '#135749');
  assert.equal(document.getElementById('percent').textContent, '0.8%');
});

/* ---------- Geometry ---------- */

test('shape scales the longest edge to 1000 and keeps proportions', () => {
  const { shape } = loadPage().window.RouteInk;
  const route = shape([[[0, 0], [100, 50]]], 'line');
  assert.equal(route.name, 'line');
  assert.equal(route.w, 1000);
  assert.equal(route.h, 500);
  assert.equal(route.path, 'M0 0L1000 500');
});

test('shape rejects a route without distinct points', () => {
  const { shape } = loadPage().window.RouteInk;
  assert.throws(() => shape([[[5, 5]]], 'dot'), /distinct points/);
});

/* ---------- GPX parsing ---------- */

test('readGPX parses separate track segments', () => {
  const { readGPX } = loadPage().window.RouteInk;
  const route = readGPX(gpx(track([0, 0], [1, 1]) + track([2, 2], [3, 3])), 'two.gpx');
  assert.equal(route.name, 'two.gpx');
  assert.equal((route.path.match(/M/g) || []).length, 2);
});

test('readGPX falls back to route points', () => {
  const { readGPX } = loadPage().window.RouteInk;
  const route = readGPX(gpx('<rte><rtept lat="0" lon="0"/><rtept lat="1" lon="1"/></rte>'), 'route.gpx');
  assert.match(route.path, /^M/);
});

test('readGPX rejects invalid input clearly', () => {
  const { readGPX } = loadPage().window.RouteInk;
  assert.throws(() => readGPX('<notgpx/>', 'x.gpx'), /Invalid GPX file/);
  assert.throws(() => readGPX('<!DOCTYPE gpx><gpx/>', 'x.gpx'), /document type/);
  assert.throws(() => readGPX(gpx(track([0, 0])), 'x.gpx'), /at least two distinct/);
  // An out-of-range coordinate splits the segment, leaving single points behind.
  assert.throws(() => readGPX(gpx(track([0, 0], [181, 0], [1, 1])), 'x.gpx'), /at least two distinct/);
});

test('readGPX unwraps longitudes across the antimeridian', () => {
  const { readGPX } = loadPage().window.RouteInk;
  const route = readGPX(gpx(track([179.9, 10], [-179.9, 10.1])), 'dateline.gpx');
  assert.equal(route.w, 1000);
  assert.ok(route.h > 400 && route.h < 600, `expected a short route, got height ${route.h}`);
});

test('readGPX corrects longitude for latitude', () => {
  const { readGPX } = loadPage().window.RouteInk;
  const equator = readGPX(gpx(track([0, -0.5], [1, 0.5])), 'equator.gpx');
  const north = readGPX(gpx(track([0, 60], [1, 61])), 'north.gpx');
  assert.equal(equator.w, 1000);
  assert.equal(equator.h, 1000);
  assert.equal(north.h, 1000);
  assert.ok(north.w > 450 && north.w < 550, `expected cos(60.5°) ≈ 0.49, got ${north.w}`);
});

/* ---------- Rendering ---------- */

test('renderSpec sizes the longest edge and draws the route', () => {
  const { shape, renderSpec } = loadPage().window.RouteInk;
  const route = shape([[[0, 0], [100, 50]]], 'line');
  const spec = renderSpec(route, { weight: 8, ink: '#123456', longest: 4000 });
  assert.equal(Math.max(spec.width, spec.height), 4000);
  assert.equal(spec.height, 2107);
  assert.ok(spec.svg.includes('stroke="#123456"'));
  assert.ok(spec.svg.includes('stroke-width="8"'));
  assert.ok(spec.svg.includes('viewBox="0 0 1056'));
});

/* ---------- Export helpers ---------- */

test('filename strips extensions and unsafe characters', () => {
  const { filename } = loadPage().window.RouteInk;
  assert.equal(filename({ name: 'morning walk.gpx' }, 'svg'), 'morning walk.svg');
  assert.equal(filename({ name: 'a/b:c.xml' }, 'png'), 'a_b_c.png');
  assert.equal(filename({ name: '' }, 'png'), 'route.png');
});

test('crc32 matches the standard check value', () => {
  const { crc32 } = loadPage().window.RouteInk;
  const data = new TextEncoder().encode('123456789');
  assert.equal(crc32(data), 0xcbf43926);
  if (typeof zlib.crc32 === 'function') assert.equal(crc32(data), zlib.crc32(data));
});

test('zip writes a readable archive', async () => {
  const { zip } = loadPage().window.RouteInk;
  const data = new TextEncoder().encode('hello');
  const bytes = new Uint8Array(await zip([{ name: 'a.txt', data }]).arrayBuffer());

  assert.deepEqual([...bytes.slice(0, 4)], [80, 75, 3, 4]);
  assert.equal(new TextDecoder().decode(bytes.slice(30, 35)), 'a.txt');
  assert.equal(new TextDecoder().decode(bytes.slice(35, 40)), 'hello');

  const end = bytes.length - 22;
  assert.deepEqual([...bytes.slice(end, end + 4)], [80, 75, 5, 6]);
  assert.equal(bytes[end + 10], 1); // one entry
  const directoryOffset = readU32(bytes, end + 16);
  assert.deepEqual([...bytes.slice(directoryOffset, directoryOffset + 4)], [80, 75, 1, 2]);
});

/* ---------- User journeys ---------- */

test('loading GPX files updates the preview', async () => {
  const { window } = loadPage();
  const { document } = window;
  const file = (text, name) => new window.File([text], name, { type: 'application/xml' });

  await window.RouteInk.loadFiles([file(gpx(track([0, 0], [1, 1])), 'walk.gpx')]);
  assert.equal(document.getElementById('name').textContent, 'walk.gpx');
  assert.equal(document.getElementById('save').textContent, 'Save PNG');
  assert.equal(document.getElementById('pick').hidden, true);

  await window.RouteInk.loadFiles([file(gpx(track([0, 0], [1, 1])), 'a.gpx'), file(gpx(track([2, 2], [3, 3])), 'b.gpx')]);
  assert.equal(document.getElementById('pick').hidden, false);
  assert.equal(document.getElementById('batch').hidden, false);
  assert.equal(document.getElementById('pick').options.length, 2);

  await window.RouteInk.loadFiles([file('<notgpx/>', 'bad.gpx')]);
  assert.match(document.getElementById('notice').textContent, /bad\.gpx — Invalid GPX file\./);
});

test('controls update the preview', () => {
  const { window } = loadPage();
  const { document } = window;
  const fire = (id, value) => {
    const element = document.getElementById(id);
    element.value = value;
    element.dispatchEvent(new window.Event('input'));
  };

  document.getElementById('mode').click();
  assert.ok(document.getElementById('stage').classList.contains('dark'));
  assert.equal(document.getElementById('mode').textContent, 'Light preview');

  document.querySelector('#swatches button[data-col="#111111"]').click();
  assert.equal(document.getElementById('ink').value, '#111111');
  assert.equal(document.getElementById('hex').textContent, '#111111');
  assert.ok(!document.getElementById('stage').classList.contains('dark'));

  fire('weight', '20');
  assert.equal(document.getElementById('percent').textContent, '2.0%');

  fire('format', 'svg');
  assert.equal(document.getElementById('sizeGroup').hidden, true);
  assert.equal(document.getElementById('save').textContent, 'Save example SVG');
});

test('saving the example as SVG downloads it', async () => {
  const { window } = loadPage();
  const { document } = window;
  const blobs = [];
  const downloads = [];
  window.URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return 'blob:route-ink';
  };
  window.URL.revokeObjectURL = () => {};
  window.setTimeout = () => 0;
  window.HTMLAnchorElement.prototype.click = function () {
    downloads.push(this.download);
  };

  const format = document.getElementById('format');
  format.value = 'svg';
  format.dispatchEvent(new window.Event('input'));
  document.getElementById('save').click();
  await tick();

  assert.deepEqual(downloads, ['Example route.svg']);
  const svg = await blobs[0].text();
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('stroke="#135749"'));
});

test('saving all routes as SVG builds a ZIP download', async () => {
  const { window } = loadPage();
  const { document } = window;
  const blobs = [];
  const downloads = [];
  window.URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return 'blob:route-ink';
  };
  window.URL.revokeObjectURL = () => {};
  window.setTimeout = () => 0;
  window.HTMLAnchorElement.prototype.click = function () {
    downloads.push(this.download);
  };

  const file = (text, name) => new window.File([text], name, { type: 'application/xml' });
  await window.RouteInk.loadFiles([
    file(gpx(track([0, 0], [1, 1])), 'first.gpx'),
    file(gpx(track([2, 2], [3, 3])), 'second.gpx'),
  ]);
  const format = document.getElementById('format');
  format.value = 'svg';
  format.dispatchEvent(new window.Event('input'));
  document.getElementById('batch').click();
  await tick();

  assert.deepEqual(downloads, ['routes.zip']);
  const bytes = new Uint8Array(await blobs[0].arrayBuffer());
  const text = new TextDecoder().decode(bytes);
  assert.ok(text.includes('01-first.svg'));
  assert.ok(text.includes('02-second.svg'));
  assert.deepEqual([...bytes.slice(0, 2)], [80, 75]);
});
