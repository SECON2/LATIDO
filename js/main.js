// LATIDO · arranque
import { start } from './ui.js';
start();
if ('serviceWorker' in navigator && location.protocol === 'https:') {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => { }));
}
