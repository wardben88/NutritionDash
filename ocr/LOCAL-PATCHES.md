# Local OCR resilience patches
The vendored Tesseract.js 7 browser bundles remain local, alongside their existing licenses.
Two small changes are made to the minified distributions:
- `tesseract.min.js`: optional `onWorker` callback exposes the newly spawned native worker before initialization; the initialization promise rejects on failures in the complete load/language/initialize chain instead of swallowing them.
- `worker.min.js`: asynchronous Tesseract core initialization failures report a rejected job rather than leaving startup unresolved.

The dashboard uses these hooks to terminate a startup that has timed out or been cancelled, and retries with a fresh worker. If updating the vendored bundles, preserve these behaviors or adapt the dashboard's cancellation logic. Run `node --test tests/tanita.test.cjs` after changes.
