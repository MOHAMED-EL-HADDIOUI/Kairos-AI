// PDF.js loader wrapper - imports ES module and exposes globally
import * as pdfjsLib from './pdf.min.mjs';

// Set worker path to the local vendor directory (relative to index.html)
pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/vendor/pdf.worker.min.mjs';

// Expose globally for cv-parser.js compatibility
window.pdfjsLib = pdfjsLib;

// Log confirmation that PDF.js loaded
console.log('[PDF.js] Library loaded successfully, version:', pdfjsLib.version);
