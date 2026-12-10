// Registers the offline helper (sw.js). After a console has been opened once,
// its files are on the phone and the app works without internet.
if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(e => console.warn('offline mode unavailable', e));
}
