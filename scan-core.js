// Pure batch and scan rules; shared by the camera and manual entry.
export function validBarcode(value) {
  if (!/^\d{8}$|^\d{12,14}$/.test(value)) return false;
  let sum = 0;
  for (let i = value.length - 2, weight = 3; i >= 0; i--, weight = 4 - weight) {
    sum += Number(value[i]) * weight;
  }
  return (10 - sum % 10) % 10 === Number(value.at(-1));
}
export class ScanGate {
  constructor() { this.reset(); }
  reset() { this.locked = null; this.awaySince = null; this.candidate = null; this.hits = 0; }
  observe(value, now) {
    if (value === null) {
      if (this.awaySince === null) this.awaySince = now;
      this.candidate = null; this.hits = 0;
      if (now - this.awaySince >= 1200) this.locked = null;
      return false;
    }
    this.awaySince = null;
    if (!validBarcode(value) || value === this.locked) return false;
    if (value !== this.candidate) { this.candidate = value; this.hits = 1; return false; }
    if (++this.hits < 3) return false;
    this.locked = value; this.candidate = null; this.hits = 0;
    return true;
  }
}
export function batchRows(batch) {
  return [...batch].map(([barcode, quantity]) => ({ barcode, quantity }));
}
