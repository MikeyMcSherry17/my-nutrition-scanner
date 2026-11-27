# My Nutrition scanner

Standalone HTTPS camera page for the existing Apps Script nutrition app. Camera images and the temporary scan batch stay in the browser; this repository contains no database records or credentials.

Uses native BarcodeDetector for EAN-8, EAN-13 and UPC-A on supporting browsers (target: Chrome on Samsung Android). Other browsers retain manual entry. Three matching detections confirm a scan. A held barcode counts once; 1.2 seconds without a visible valid code rearms it. The explicit repeat button rearms immediately. Quantities can be edited from 1 to 99.

Open from Apps Script using window.open with the caller origin and a cryptographic session token in the URL fragment. Batch transfer uses postMessage, exact origin/source checks, a session token, delivery ID and acknowledgment. The receiver must deduplicate delivery IDs and validate all items. No public database endpoint is required.

Verification: checksum validation, three-frame confirmation, held-code suppression, removal/reentry and intentional repeat passed in a JavaScript test harness. Physical-camera and Android handoff testing remain required.
