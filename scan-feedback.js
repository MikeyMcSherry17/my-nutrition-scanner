// Feedback confirms that a barcode was accepted into the local scan batch.
let audio = null;
let toast = null;
let hideTimer = null;
export function unlockScanSound() {
  try {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    if (!audio || audio.state === 'closed') audio = new Audio();
    if (audio.state === 'suspended') Promise.resolve(audio.resume()).catch(() => {});
  } catch (_) { /* Visual feedback remains available when audio is blocked. */ }
}
export function showScanFeedback(barcode, quantity) {
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'scan-feedback';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    Object.assign(toast.style, {
      position: 'fixed', top: 'max(20px, env(safe-area-inset-top))',
      left: '50%', transform: 'translateX(-50%)', zIndex: '1000',
      background: '#174c38', color: '#fff', borderRadius: '14px',
      padding: '14px 22px', boxShadow: '0 6px 24px #0003',
      fontSize: '1.1rem', fontWeight: '600', textAlign: 'center',
      width: 'max-content', maxWidth: 'calc(100vw - 32px)',
      pointerEvents: 'none'
    });
    document.body.append(toast);
  }
  toast.textContent = '✓ Added · Quantity ' + quantity;
  toast.setAttribute('aria-label', 'Barcode ' + barcode + ' added. Quantity ' + quantity);
  toast.hidden = false;
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => { toast.hidden = true; }, 1000);
  try {
    if (!audio || audio.state !== 'running') return;
    const tone = audio.createOscillator(), gain = audio.createGain();
    tone.type = 'sine'; tone.frequency.value = 1046.5;
    tone.connect(gain); gain.connect(audio.destination);
    const now = audio.currentTime;
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.12, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
    tone.start(now); tone.stop(now + 0.12);
    tone.onended = () => { tone.disconnect(); gain.disconnect(); };
  } catch (_) { /* A sound failure must never interrupt scanning. */ }
}
