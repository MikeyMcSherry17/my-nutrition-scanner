import {validBarcode, ScanGate, batchRows} from './scan-core.js';
import {unlockScanSound, showScanFeedback} from './scan-feedback.js';
const $ = id => document.getElementById(id);
const batch = new Map(), gate = new ScanGate();
let stream = null, running = false, generation = 0, pending = null, retryTimer = null;
const params = new URLSearchParams(location.hash.slice(1));
const parentOrigin = params.get('origin'), token = params.get('token');
const connected = Boolean(window.opener && parentOrigin &&
 /^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(parentOrigin) &&
 /^[a-f0-9]{32}$/.test(token || ''));
history.replaceState(null, '', location.pathname + location.search);
if (connected) $('connection').textContent = 'Connected to My Nutrition. Review quantities, then return the batch.';
function status(text) { $('status').textContent = text; }
function render() {
  $('batch').replaceChildren();
  let total = 0;
  for (const [barcode, quantity] of batch) {
    total += quantity;
    const li = document.createElement('li'), label = document.createElement('label');
    label.textContent = barcode;
    const input = document.createElement('input');
    input.type = 'number'; input.min = '1'; input.max = '99'; input.value = quantity;
    input.setAttribute('aria-label', 'Quantity for ' + barcode);
    input.disabled = Boolean(pending);
    input.addEventListener('change', () => {
      const value = Number(input.value);
      if (Number.isInteger(value) && value >= 1 && value <= 99) batch.set(barcode, value);
      render();
    });
    const remove = document.createElement('button');
    remove.className = 'secondary'; remove.textContent = 'Remove'; remove.disabled = Boolean(pending);
    remove.addEventListener('click', () => { batch.delete(barcode); render(); });
    const controls = document.createElement('div'); controls.className = 'row';
    controls.append(input, remove); li.append(label, controls); $('batch').append(li);
  }
  $('count').textContent = batch.size + ' products · ' + total + ' items';
  $('send').disabled = !connected || !batch.size || Boolean(pending);
}
function add(value) {
  if (pending) return;
  if (!validBarcode(value)) { status('Enter a valid EAN or UPC barcode, including its check digit.'); return; }
  if (!batch.has(value) && batch.size >= 100) { status('Return this batch before adding more products.'); return; }
  if ((batch.get(value) || 0) >= 99) { status('Maximum quantity is 99 per product.'); return; }
  batch.set(value, (batch.get(value) || 0) + 1); render();
  status('Added ' + value + '. Quantity: ' + batch.get(value));
  showScanFeedback(value, batch.get(value));
  if (navigator.vibrate) navigator.vibrate(60);
}
function stop() {
  running = false; generation++;
  if (stream) stream.getTracks().forEach(track => track.stop());
  stream = null; $('preview').srcObject = null; $('preview').hidden = true;
  $('start').disabled = Boolean(pending); $('stop').disabled = true; $('repeat').disabled = true;
}
async function start() {
  unlockScanSound();
  stop();
  const run = generation;
  $('start').disabled = true;
  try {
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw Error('Camera requires a secure browser page.');
    if (!window.BarcodeDetector) throw Error('This browser has no barcode detector. Use Chrome on Android or manual entry.');
    const supported = await BarcodeDetector.getSupportedFormats();
    const formats = ['ean_13','ean_8','upc_a'].filter(f => supported.includes(f));
    if (!formats.length) throw Error('This browser does not support food barcode formats. Use manual entry.');
    const detector = new BarcodeDetector({formats});
    const camera = await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280}},audio:false});
    if (run !== generation) { camera.getTracks().forEach(t => t.stop()); return; }
    stream = camera; $('preview').srcObject = stream; $('preview').hidden = false;
    await $('preview').play();
    if (run !== generation) return;
    running = true; gate.reset(); $('stop').disabled = false; $('repeat').disabled = false;
    status('Camera ready. Hold a barcode steady.');
    async function frame() {
      if (!running || run !== generation) return;
      try {
        const results = await detector.detect($('preview'));
        if (!running || run !== generation) return;
        const value = results.find(result => validBarcode(result.rawValue))?.rawValue || null;
        if (gate.observe(value, performance.now())) add(value);
      } catch (error) {
        stop(); status('Scanning stopped: ' + error.message); return;
      }
      if (running && run === generation) setTimeout(frame, 160);
    }
    frame();
  } catch (error) {
    if (run !== generation) return;
    stop(); status(error.name + ': ' + error.message);
  }
}
$('start').addEventListener('click', start);
$('stop').addEventListener('click', () => { stop(); status('Camera stopped.'); });
$('repeat').addEventListener('click', () => { gate.reset(); status('Ready to count the same barcode once more.'); });
$('manual').addEventListener('submit', e => { e.preventDefault(); unlockScanSound(); add($('barcode').value.trim()); $('barcode').value = ''; });
window.addEventListener('pagehide', stop);
document.addEventListener('visibilitychange', () => { if (document.hidden && running) { stop(); status('Camera paused. Tap Start camera to resume.'); } });
function sendPending() {
  if (!window.opener || window.opener.closed) {
    clearInterval(retryTimer); pending = null; render();
    status('My Nutrition was closed. Keep this tab open and copy your barcodes back manually.'); return;
  }
  window.opener.postMessage(pending, parentOrigin);
}
$('send').addEventListener('click', () => {
  stop();
  clearInterval(retryTimer);
  pending = pending || {type:'my-nutrition:batch', token, id:crypto.randomUUID(), items:batchRows(batch)};
  render(); status('Returning batch. Keep both tabs open until confirmed.');
  sendPending(); let attempts = 0;
  retryTimer = setInterval(() => {
    if (++attempts >= 15) {
      clearInterval(retryTimer);
      // Preserve the same id on retry so the receiver can deduplicate delivery.
      $('send').disabled = false; $('send').textContent = 'Retry returning batch';
      status('No confirmation yet. Keep My Nutrition open, then retry. Your batch is still here.');
      return;
    }
    sendPending();
  }, 1500);
});
window.addEventListener('message', event => {
  if (!connected || event.origin !== parentOrigin || event.source !== window.opener ||
      event.data?.type !== 'my-nutrition:batch-ack' || event.data.token !== token ||
      event.data.id !== pending?.id) return;
  clearInterval(retryTimer);
  if (event.data.error) {
    for (const barcode of event.data.accepted || []) batch.delete(barcode);
    pending = null; render(); $('start').disabled = false;
    $('send').textContent = 'Return remaining batch'; status(event.data.error); return;
  }
  pending = null; batch.clear(); render(); $('start').disabled = false;
  status('Batch received by My Nutrition. Return to the original tab to review product results.');
  $('connection').textContent = 'You can close this scanner tab.';
});
render();
