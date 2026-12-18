'use strict';
// build.py generates a new cache name when any app file changes.
const scope = self.registration.scope;
const prefix = 'wortly:' + scope + ':';
const version = prefix + '20261218-remove-sample-action-v1';
const files = ["index.html", "app.js", "audio.js", "vendor/fflate-0.8.4.js", "style.css", "pwa.js", "manifest.webmanifest", "logo.svg", "scene.svg", "jakarta.ttf", "icon-180.png", "icon-192.png", "icon-512.png"];
const urls = files.map(file => new URL(file, scope).href);
const entry = new URL('index.html', scope).href;

self.addEventListener('install', event => {
 event.waitUntil((async () => {
  const cache = await caches.open(version);
  await cache.addAll(urls.map(url => new Request(url, {cache:'reload', redirect:'error'})));
 })());
});

// Let existing tabs finish with their current version before retiring its cache.
self.addEventListener('activate', event => {
 event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith(prefix) && name !== version)
   .map(name => caches.delete(name)));
  await self.clients.claim();
 })());
});

self.addEventListener('message', event => {
 if (event.data !== 'check-offline' || !event.ports[0]) return;
 event.waitUntil((async () => {
  const cache = await caches.open(version);
  const keys = new Set((await cache.keys()).map(request => request.url));
  event.ports[0].postMessage({complete:urls.every(url => keys.has(url))});
 })());
});

self.addEventListener('fetch', event => {
 const request = event.request;
 if (request.method !== 'GET') return;
 const url = new URL(request.url);
 url.search = '';
 url.hash = '';
 const target = url.href === scope ? entry : url.href;
 if (!urls.includes(target)) return;
 event.respondWith((async () => {
  const cached = await caches.match(target, {cacheName:version});
  return cached || fetch(request);
 })());
});
