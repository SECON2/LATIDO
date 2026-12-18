// LATIDO · arranque + actualizaciones automáticas
import { start } from './ui.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  let done = false;
  // el service worker nuevo avisa al activarse: recarga una vez para estrenar la versión
  navigator.serviceWorker.addEventListener('message', e => { if (e.data === 'reload' && !done) { done = true; location.reload(); } });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
    reg.update().catch(() => { });
    // en iPhone la app suele "despertar" sin recargar: comprueba también al volver a primer plano
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => { }); });
  }).catch(() => { }));
}
