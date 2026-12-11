const phantomProviderScript =
  'chrome-extension://bfnaelmomeimhlpmgjnjophhpkkoljpa/evmAsk.js';

if (process.env.NODE_ENV === 'development') {
  window.addEventListener(
    'error',
    (event) => {
      if (
        event.filename === phantomProviderScript &&
        (event.message === 'Uncaught TypeError: Cannot redefine property: ethereum' ||
          event.error?.message === 'Cannot redefine property: ethereum')
      ) {
        // Keep the browser's console diagnostic while skipping Next.js's overlay.
        event.stopImmediatePropagation();
      }
    },
    { capture: true },
  );
}
