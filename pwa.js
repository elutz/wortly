'use strict';
(() => {
 const status = document.getElementById('offlineStatus');
 const info = document.getElementById('offlineInfo');
 const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
 document.getElementById('installHelp').hidden = standalone;
 status.onclick = () => info.showModal();

 function display(label, message, style = 'warning') {
  status.className = style;
  status.firstElementChild.textContent = label;
  document.getElementById('offlineMessage').textContent = message;
 }
 function unavailable() {
  display('Offline-Modus nicht bereit', 'Verbinde dich mit dem Internet und lade die Seite erneut. Prüfe, ob dein Browser das Speichern von Websitedaten erlaubt.');
 }
 function checkStorage() {
  try {
   localStorage.setItem('wortly.test', '1');
   localStorage.removeItem('wortly.test');
   return true;
  } catch {
   display('Speichern nicht möglich', 'Dein Browser blockiert den Speicher oder er ist voll. Exportiere deine Vokabeln, bevor du diese Seite verlässt.');
   return false;
  }
 }
 if (!checkStorage()) return;
 if (!window.isSecureContext || !('serviceWorker' in navigator) || location.protocol === 'file:') {
  display('Offline-Modus nicht verfügbar', 'Öffne Wortly über eine HTTPS-Adresse in einem Browser mit Service-Worker-Unterstützung.');
  return;
 }

 async function setup() {
  const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'});
  if (!registration.active && registration.installing) {
   const worker = registration.installing;
   worker.addEventListener('statechange', () => {
    if (worker.state === 'redundant' && !registration.active) unavailable();
   });
  }
  const ready = await navigator.serviceWorker.ready;
  if (ready.scope !== registration.scope) return unavailable();
  const channel = new MessageChannel();
  const timeout = setTimeout(unavailable, 10000);
  channel.port1.onmessage = event => {
   clearTimeout(timeout);
   channel.port1.close();
   if (!event.data.complete) return unavailable();
   if (checkStorage()) display('Offline verfügbar', 'Du kannst Wortly jetzt ohne Internet öffnen, Vokabeln eingeben und lernen. Die Aussprache funktioniert offline mit einer passenden Stimme auf deinem Gerät.', 'ready');
  };
  ready.active.postMessage('check-offline', [channel.port2]);
 }
 document.getElementById('offlineMessage').textContent = 'Wortly prüft, ob alle benötigten Dateien auf diesem Gerät gespeichert sind.';
 setup().catch(unavailable);
})();
