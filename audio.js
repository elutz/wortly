'use strict';
// Piper ZIP v1 and durable audio are independent of the card storage format.
const WortlyAudio=(()=>{
 const MiB=1024*1024, utf8=new TextDecoder('utf-8',{fatal:true});
 const fail=message=>{throw new Error(message)};
 const crcTable=Uint32Array.from({length:256},(_,n)=>{
  for(let i=0;i<8;i++)n=n&1?0xedb88320^(n>>>1):n>>>1;
  return n>>>0;
 });
 function crc32(bytes){
  let crc=0xffffffff;
  for(const byte of bytes)crc=crcTable[(crc^byte)&255]^(crc>>>8);
  return (crc^0xffffffff)>>>0;
 }
 function entries(bytes){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16=n=>view.getUint16(n,true), u32=n=>view.getUint32(n,true);
  const bad=()=>fail('Das ZIP ist beschädigt oder verwendet ein nicht unterstütztes Format.');
  let end=bytes.length-22;
  while(end>=Math.max(0,bytes.length-65557) && !(u32(end)===0x06054b50 && end+22+u16(end+20)===bytes.length))end--;
  if(end<0 || bytes.length-end>65557)bad();
  const count=u16(end+10), start=u32(end+16), size=u32(end+12);
  if(u16(end+4)||u16(end+6)||u16(end+8)!==count||start+size!==end||count===65535)bad();
  if(count>10000)fail('Das ZIP enthält mehr als 10.000 Einträge.');
  const result=new Map();
  let pos=start, total=0;
  for(let i=0;i<count;i++){
   if(pos+46>end || u32(pos)!==0x02014b50)bad();
   const flags=u16(pos+8), method=u16(pos+10), packed=u32(pos+20), length=u32(pos+24);
   const nameLength=u16(pos+28), next=pos+46+nameLength+u16(pos+30)+u16(pos+32), local=u32(pos+42);
   if(next>end || u16(pos+34) || flags&~0x808 || ![0,8].includes(method) || local+30>start)bad();
   const name=utf8.decode(bytes.subarray(pos+46,pos+46+nameLength));
   if(!name || name.startsWith('/') || /[\\\0]/.test(name) || name.split('/').some(s=>!s||s==='.'||s==='..') || result.has(name)){
    fail('Das ZIP enthält ungültige oder doppelte Dateipfade.');
   }
   total+=length;
   if(total>200*MiB || length>10*MiB)fail('Das entpackte ZIP ist zu groß (200 MiB insgesamt, 10 MiB je Datei).');
   if(u32(local)!==0x04034b50 || u16(local+6)!==flags || u16(local+8)!==method)bad();
   const data=local+30+u16(local+26)+u16(local+28);
   if(data+packed>start || utf8.decode(bytes.subarray(local+30,local+30+u16(local+26)))!==name)bad();
   result.set(name,{length,packed,method,data,crc:u32(pos+16)});
   pos=next;
  }
  if(pos!==end)bad();
  return {names:result,read(name){
   const entry=result.get(name);
   if(!entry)fail('Im ZIP fehlt die Datei „'+name+'“.');
   const input=bytes.subarray(entry.data,entry.data+entry.packed);
   let output;
   try{output=entry.method===0?input:fflate.inflateSync(input,{out:new Uint8Array(entry.length)})}
   catch{fail('Die komprimierten ZIP-Daten sind beschädigt.')}
   if(output.length!==entry.length || crc32(output)!==entry.crc)fail('Eine ZIP-Prüfsumme ist ungültig.');
   return output;
  }};
 }
 function validateWav(bytes){
  const bad=()=>fail('Eine Aufnahme ist keine vollständige Mono-PCM-WAV-Datei mit 16 Bit.');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const tag=n=>String.fromCharCode(...bytes.subarray(n,n+4));
  if(bytes.length<44 || tag(0)!=='RIFF'||tag(8)!=='WAVE'||view.getUint32(4,true)+8!==bytes.length)bad();
  let fmt=false, data=false, pos=12;
  while(pos+8<=bytes.length){
   const size=view.getUint32(pos+4,true), next=pos+8+size;
   if(next>bytes.length)bad();
   if(tag(pos)==='fmt '){
    if(fmt || size<16 || view.getUint16(pos+8,true)!==1 || view.getUint16(pos+10,true)!==1 ||
     !view.getUint32(pos+12,true) || view.getUint32(pos+16,true)!==view.getUint32(pos+12,true)*2 ||
     view.getUint16(pos+20,true)!==2 || view.getUint16(pos+22,true)!==16)bad();
    fmt=true;
   }
   if(tag(pos)==='data'){
    if(data || !size || size%2)bad();
    data=true;
   }
   pos=next+(size%2);
  }
  if(!fmt||!data||pos!==bytes.length)bad();
 }
 async function readPackage(file,parseCards,check=()=>{}){
  if(!globalThis.crypto?.subtle)fail('Die Prüfung von Audio-ZIPs benötigt HTTPS oder localhost.');
  if(file.size>50*MiB)fail('Das ZIP darf höchstens 50 MiB groß sein.');
  const zip=entries(new Uint8Array(await file.arrayBuffer()));
  check();
  let manifest;
  try{manifest=JSON.parse(utf8.decode(zip.read('manifest.json')))}
  catch{fail('Das ZIP enthält kein gültiges Manifest.')}
  if(!manifest || manifest.format!=='wortly-audio'||manifest.version!==1||manifest.language!=='is-IS'||
   manifest.csv!=='vokabeln.csv'||typeof manifest.voice!=='string'||!manifest.voice.trim()||!Array.isArray(manifest.audio)){
   fail('Erwartet wird ein Wortly-Audio-Paket der Version 1 für Isländisch.');
  }
  const csv=utf8.decode(zip.read('vokabeln.csv'));
  const parsed=parseCards(csv), words=new Set();
  // Validate all rows, including duplicates, against the producer's strict CSV contract.
  const lines=csv.replace(/^\uFEFF/,'').split(/\r\n?|\n/).filter(s=>s.trim());
  const header=readRow(lines.shift(),';',1).map(s=>s.toLowerCase());
  if(!['["isländisch","deutsch"]','["isländisch","deutsch","gemerkt"]'].includes(JSON.stringify(header)))fail('Die Paket-CSV hat eine ungültige Kopfzeile.');
  for(const [i,line] of lines.entries()){
   const fields=readRow(line,';',i+2);
   if(fields.length!==header.length)fail('Die Paket-CSV enthält eine falsche Spaltenanzahl.');
   words.add(fields[0].replace(/^'(?=[=+@'\-])/,'').normalize('NFC'));
  }
  const audio=[], seen=new Set(), expected=new Set(['manifest.json','vokabeln.csv']);
  for(const item of manifest.audio){
   check();
   if(!item || typeof item.text!=='string' || item.text!==item.text.trim().normalize('NFC') || !words.has(item.text) || seen.has(item.text))fail('Das Manifest enthält eine ungültige Audiozuordnung.');
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(item.text));
   const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
   if(item.file!=='audio/'+hash+'.wav')fail('Ein Audio-Dateiname passt nicht zum Sprechtext.');
   const wav=zip.read(item.file);
   validateWav(wav);
   audio.push({text:item.text,language:'is-IS',voice:manifest.voice,blob:new Blob([wav],{type:'audio/wav'})});
   seen.add(item.text);expected.add(item.file);
   await new Promise(resolve=>setTimeout(resolve,0));
  }
  check();
  if(seen.size!==words.size || zip.names.size!==expected.size || [...zip.names.keys()].some(n=>!expected.has(n)))fail('CSV, Manifest und Audiodateien sind nicht vollständig aufeinander abgestimmt.');
  return {...parsed,audio};
 }
 const databaseName='wortly-audio:'+new URL('.',document.baseURI).pathname;
 let database;
 function open(){
  if(!database)database=new Promise((resolve,reject)=>{
   const request=indexedDB.open(databaseName,1);
   request.onupgradeneeded=()=>request.result.createObjectStore('audio',{keyPath:['language','text']});
   request.onerror=()=>reject(request.error);
   request.onblocked=()=>reject(new Error('Audiospeicher wird durch ein anderes Fenster blockiert.'));
   request.onsuccess=()=>{
    const db=request.result;
    db.onversionchange=()=>{db.close();database=null};
    resolve(db);
   };
  }).catch(error=>{database=null;throw error});
  return database;
 }
 async function store(records){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('audio','readwrite');
   tx.oncomplete=resolve;
   tx.onabort=()=>reject(tx.error||new Error('Audiospeicherung abgebrochen.'));
   try{for(const record of records)tx.objectStore('audio').put(record)}
   catch(error){tx.abort();reject(error)}
  });
 }
 async function get(language,text){
  const db=await open();
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('audio','readonly'), request=tx.objectStore('audio').get([language,text.normalize('NFC')]);
   tx.oncomplete=()=>resolve(request.result?.blob);
   tx.onabort=()=>reject(tx.error);
  });
 }
 return {readPackage,store,get};
})();
