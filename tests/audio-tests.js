'use strict';
(async()=>{
 const results=document.getElementById('results'), frame=document.querySelector('iframe');
 await new Promise(resolve=>{
  if(frame.contentWindow.location.pathname.endsWith('/index.html') && frame.contentDocument?.readyState==='complete')resolve();
  else frame.addEventListener('load',resolve,{once:true});
 });
 const win=frame.contentWindow, doc=win.document;
 const api=win.eval('WortlyAudio'), parse=win.eval('parseList'), encoder=new TextEncoder();
 const output=[];
 function assert(condition,message='Unerwartetes Ergebnis'){if(!condition)throw new Error(message)}
 async function test(name,fn){
  try{await fn();output.push('OK '+name)}catch(error){output.push('FEHLER '+name+': '+error.message)}
  results.textContent=output.join('\n');
 }
 async function rejects(fn){let rejected=false;try{await fn()}catch{rejected=true}assert(rejected,'Ungültige Eingabe akzeptiert')}
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 async function until(fn){for(let i=0;i<200;i++){if(fn())return;await wait(25)}throw new Error('Zeitüberschreitung')}
 function wav(){
  const bytes=new Uint8Array(444), v=new DataView(bytes.buffer);
  function tag(n,s){bytes.set(encoder.encode(s),n)}
  tag(0,'RIFF');v.setUint32(4,436,true);tag(8,'WAVE');tag(12,'fmt ');v.setUint32(16,16,true);
  v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,22050,true);v.setUint32(28,44100,true);
  v.setUint16(32,2,true);v.setUint16(34,16,true);tag(36,'data');v.setUint32(40,400,true);
  return bytes;
 }
 async function fixture(text='Þjóð',translation='Volk',mark='Ja'){
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
  const file='audio/'+hash+'.wav';
  const manifest={format:'wortly-audio',version:1,csv:'vokabeln.csv',language:'is-IS',voice:'test',audio:[{text,file}]};
  const files={'vokabeln.csv':encoder.encode('\uFEFFIsländisch;Deutsch;Gemerkt\r\n'+text+';'+translation+';'+mark+'\r\n'),[file]:wav()};
  function pack(){return new File([fflate.zipSync({...files,'manifest.json':encoder.encode(JSON.stringify(manifest))})],'test.zip',{type:'application/zip'})}
  return {files,manifest,file,pack};
 }
 const fixture1=await fixture();
 await test('Piper-Vertrag: CSV, Markierung und WAV',async()=>{
  const p=await api.readPackage(fixture1.pack(),parse);
  assert(p.cards.length===1 && p.cards[0].star && p.cards[0].pair[0]==='Þjóð' && p.audio.length===1);
 });
 await test('WAV lässt sich im Browser laden',async()=>{
  const p=await api.readPackage(fixture1.pack(),parse), url=URL.createObjectURL(p.audio[0].blob), audio=new Audio(url);
  try{await new Promise((resolve,reject)=>{audio.onloadedmetadata=resolve;audio.onerror=()=>reject(new Error('WAV unlesbar'));audio.load()});assert(audio.duration>0)}finally{URL.revokeObjectURL(url)}
 });
 await test('Unicode-NFC und CSV-Formelschutz',async()=>{
  const p=await fixture('=Þjóð','Übersetzung');
  p.files['vokabeln.csv']=encoder.encode("Isländisch;Deutsch\n'=Þjóð;Übersetzung\n");
  const result=await api.readPackage(p.pack(),parse);
  assert(result.audio[0].text==='=Þjóð' && result.cards[0].pair[0]==='=Þjóð');
 });
 await test('Bestehende Karten: Audio ohne neue Karte',async()=>{
  const p=await api.readPackage(fixture1.pack(),text=>parse(text,[{pair:['Þjóð','Volk']}]));
  assert(p.cards.length===0 && p.duplicates===1 && p.audio.length===1);
 });
 for(const [name,mutate] of [
  ['Falsche Version',p=>p.manifest.version=2],
  ['Falsche Sprache',p=>p.manifest.language='de-DE'],
  ['Fehlende Aufnahme',p=>delete p.files[p.file]],
  ['Falscher Hash',p=>p.manifest.audio[0].file='audio/falsch.wav'],
  ['Doppelte Zuordnung',p=>p.manifest.audio.push(p.manifest.audio[0])],
  ['Ungültiges WAV',p=>p.files[p.file]=new Uint8Array(44)],
  ['Falsche CSV-Spaltenzahl',p=>p.files['vokabeln.csv']=encoder.encode('Isländisch;Deutsch;Gemerkt\nÞjóð;Volk\n')],
  ['Zusätzliche Datei',p=>p.files['unerwartet.txt']=encoder.encode('x')],
  ['Unsicherer Pfad',p=>p.files['../ausbruch']=encoder.encode('x')],
  ['Ungültiges UTF-8',p=>p.files['vokabeln.csv']=new Uint8Array([255])],
  ['Leere CSV',p=>p.files['vokabeln.csv']=encoder.encode('Isländisch;Deutsch\n')],
 ])await test(name+' wird abgewiesen',async()=>{const p=await fixture();mutate(p);await rejects(()=>api.readPackage(p.pack(),parse))});
 await test('Beschädigte Prüfsumme wird abgewiesen',async()=>{
  const raw=new Uint8Array(await fixture1.pack().arrayBuffer());
  const view=new DataView(raw.buffer);
  for(let i=0;i<raw.length-46;i++)if(view.getUint32(i,true)===0x02014b50){raw[i+16]^=1;break}
  await rejects(()=>api.readPackage(new File([raw],'bad.zip'),parse));
 });
 await test('Abgebrochene Dateiprüfung',async()=>{
  await rejects(()=>api.readPackage(fixture1.pack(),parse,()=>{throw new Error('Abbruch')}));
 });
 await test('ZIP-Größenlimit',async()=>{
  await rejects(()=>api.readPackage({size:51*1024*1024},parse));
 });
 await test('IndexedDB speichert und ersetzt Audio',async()=>{
  const p=await api.readPackage(fixture1.pack(),parse);
  await api.store(p.audio);
  assert((await api.get('is-IS','Þjóð')).size===444);
  await api.store([{...p.audio[0],blob:new Blob(['ersetzt'])}]);
  assert(await (await api.get('is-IS','Þjóð')).text()==='ersetzt');
  await api.store(p.audio);
 });
 await test('Kartenspeicher und Lernstand bleiben beim Audioimport erhalten',async()=>{
  const before=win.localStorage.getItem('wortly.v1');
  await api.store((await api.readPackage(fixture1.pack(),parse)).audio);
  assert(win.localStorage.getItem('wortly.v1')===before);
 });
 await test('Abgebrochene IndexedDB-Transaktion ersetzt keine Aufnahme',async()=>{
  await rejects(()=>api.store([
   {language:'is-IS',text:'Þjóð',blob:new Blob(['darf nicht gespeichert werden'])},
   {language:'is-IS',blob:new Blob(['ungültiger Schlüssel'])},
  ]));
  assert((await api.get('is-IS','Þjóð')).size===444);
 });
 await test('Importdialog übernimmt Karten und Audio',async()=>{
  doc.getElementById('import').click();
  const input=doc.getElementById('csvFile'), dt=new win.DataTransfer();dt.items.add(fixture1.pack());input.files=dt.files;
  input.dispatchEvent(new win.Event('change'));
  await until(()=>!doc.getElementById('save').disabled);
  doc.getElementById('save').click();
  await until(()=>!doc.getElementById('dialog').open);
  assert(win.eval("state.cards.some(c=>c.pair[0]==='Þjóð' && c.star)"));
  assert(JSON.parse(win.localStorage.getItem('wortly.v1')).cards.some(c=>c.pair[0]==='Þjóð'));
 });
 await test('Erneuter Import erhält Karten und beide Lernrunden',async()=>{
  const before=win.eval('JSON.stringify(state)');
  doc.getElementById('import').click();
  const input=doc.getElementById('csvFile'), dt=new win.DataTransfer();dt.items.add(fixture1.pack());input.files=dt.files;
  input.dispatchEvent(new win.Event('change'));
  await until(()=>!doc.getElementById('save').disabled);
  assert(doc.getElementById('report').textContent.startsWith('0 neue'));
  doc.getElementById('save').click();
  await until(()=>!doc.getElementById('dialog').open);
  assert(win.eval('JSON.stringify(state)')===before);
 });
 await test('Speicherfehler übernimmt keine Karten',async()=>{
  const store=api.store;api.store=async()=>{throw new Error('QuotaExceededError')};
  try{
   const before=win.eval('JSON.stringify(state)'), p=await fixture('nýtt','neu');
   doc.getElementById('import').click();
   const input=doc.getElementById('csvFile'), dt=new win.DataTransfer();dt.items.add(p.pack());input.files=dt.files;input.dispatchEvent(new win.Event('change'));
   await until(()=>!doc.getElementById('save').disabled);
   doc.getElementById('save').click();
   await until(()=>doc.getElementById('report').className==='error');
   assert(win.eval('JSON.stringify(state)')===before);
   doc.getElementById('cancel').click();
  }finally{api.store=store}
 });
 await test('Lokales Audio bevorzugt; Kartenwechsel beendet Wiedergabe',async()=>{
  const Original=win.Audio;let played=0,stopped=0;
  win.Audio=class{async play(){played++}pause(){stopped++}removeAttribute(){}load(){}};
  try{
   win.location.hash='lernen';await wait(50);
   doc.getElementById('listen').click();await until(()=>played===1);
   doc.getElementById('flip').click();assert(stopped===1);
  }finally{win.eval('stopPronunciation()');win.Audio=Original}
 });
 await test('Systemstimme bei Deutsch, fehlendem Audio und Lesefehlern',async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(win,'speechSynthesis'), get=api.get;
  const spoken=[];
  Object.defineProperty(win,'speechSynthesis',{configurable:true,value:{cancel(){},getVoices(){return []},speak(speech){spoken.push(speech)}}});
  try{
   doc.getElementById('listen').click();await until(()=>spoken.length===1);
   assert(spoken[0].lang==='de-DE');
   api.get=async()=>null;win.eval("preparedKey=''");
   doc.getElementById('flip').click();doc.getElementById('listen').click();await until(()=>spoken.length===2);
   assert(spoken[1].lang==='is-IS');
   api.get=async()=>{throw new Error('Lesefehler')};win.eval("preparedKey='';renderRound()");
   doc.getElementById('listen').click();await until(()=>spoken.length===3);
   assert(spoken[2].lang==='is-IS');
  }finally{api.get=get;Object.defineProperty(win,'speechSynthesis',descriptor);win.eval("stopPronunciation();preparedKey='';renderRound()")}
 });
 await test('Wiedergabefehler fällt genau einmal auf Systemstimme zurück',async()=>{
  const descriptor=Object.getOwnPropertyDescriptor(win,'speechSynthesis'), Original=win.Audio;
  let spoken=0;
  Object.defineProperty(win,'speechSynthesis',{configurable:true,value:{cancel(){},getVoices(){return []},speak(){spoken++}}});
  win.Audio=class{async play(){this.onerror();throw new Error('Nicht abspielbar')}pause(){}removeAttribute(){}load(){}};
  try{doc.getElementById('listen').click();await until(()=>spoken===1);await wait(30);assert(spoken===1)}
  finally{win.Audio=Original;Object.defineProperty(win,'speechSynthesis',descriptor);win.eval('stopPronunciation()')}
 });
 await test('Kartenspeicherfehler meldet gespeichertes Audio und vorübergehende Karten',async()=>{
  const setItem=win.Storage.prototype.setItem, before=win.localStorage.getItem('wortly.v1');
  try{
   const p=await fixture('nýtt','neu');
   doc.getElementById('import').click();
   const input=doc.getElementById('csvFile'), dt=new win.DataTransfer();dt.items.add(p.pack());input.files=dt.files;input.dispatchEvent(new win.Event('change'));
   await until(()=>!doc.getElementById('save').disabled);
   win.Storage.prototype.setItem=function(key,value){if(key==='wortly.v1')throw new Error('QuotaExceededError');return setItem.call(this,key,value)};
   doc.getElementById('save').click();
   await until(()=>doc.getElementById('report').className==='error');
   assert(doc.getElementById('report').textContent.includes('Audio wurde gespeichert.'));
   assert(win.localStorage.getItem('wortly.v1')===before);
   assert((await api.get('is-IS','nýtt')).size===444);
   doc.getElementById('cancel').click();
  }finally{win.Storage.prototype.setItem=setItem}
 });
 await test('Audio bleibt nach Neuladen verfügbar',async()=>{
  await new Promise(resolve=>{frame.onload=resolve;win.location.reload()});
  assert((await frame.contentWindow.eval('WortlyAudio').get('is-IS','Þjóð')).size===444);
 });
 await test('PWA enthält neue Offline-Ressourcen',async()=>{
  const sw=await navigator.serviceWorker.ready;
  if(sw.waiting)throw new Error('Alte Testversion noch aktiv');
  const names=await caches.keys(), cache=await caches.open(names.find(n=>n.endsWith('piper-audio-v1')));
  for(const name of ['index.html','app.js','audio.js','vendor/fflate-0.8.4.js'])assert(await cache.match(new URL('../'+name,location.href)),'Fehlt im Cache: '+name);
 });
 if(new URLSearchParams(location.search).has('piper'))await test('Vorhandenes Piper-ZIP vollständig lesen und speichern',async()=>{
  const response=await fetch('../piper/Wortly-Audio.zip');assert(response.ok,'Piper-ZIP fehlt');
  const api=frame.contentWindow.eval('WortlyAudio');
  const p=await api.readPackage(new File([await response.blob()],'Piper.zip'),frame.contentWindow.eval('parseList'));
  assert(p.audio.length>0);await api.store(p.audio);
  for(const record of p.audio)assert((await api.get('is-IS',record.text)).size===record.blob.size);
  output.push('INFO Piper: '+p.audio.length+' Aufnahmen geprüft und gespeichert');
 });
 results.textContent=output.join('\n')+'\n'+output.filter(s=>s.startsWith('OK')).length+'/'+output.filter(s=>!s.startsWith('INFO')).length+' erfolgreich';
 document.title=output.some(s=>s.startsWith('FEHLER'))?'FEHLER':'ERFOLGREICH';
})().catch(error=>{document.getElementById('results').textContent+='\nABBRUCH '+error.stack;document.title='FEHLER'});
