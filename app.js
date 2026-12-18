"use strict";
const $ = id => document.getElementById(id);
const paths = {
 upload:'M12 16V3m-5 5 5-5 5 5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
 download:'M12 3v13m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
 learn:'M3 9 2 7l10-5 10 5-10 5L3 7M6 10v6q6 5 12 0v-6M22 7v9',
 books:'M3 4h4v16H3zM10 4v16M13 5l4-1 4 15-4 1z',
 plus:'M12 4v16M4 12h16', x:'M6 6l12 12M6 18 18 6',
 menu:'M4 6h16M4 12h16M4 18h16',
 swap:'M3 8h17l-4-4M21 16H4l4 4', arrow:'M3 12h18l-6-6m6 6-6 6',
 shuffle:'M3 6h2c6 0 7 12 13 12h3l-3-3m3 3-3 3M3 18h2q2 0 4-3M15 8q1-2 3-2h3l-3-3m3 3-3 3',
 check:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M8 12l3 3 5-6',
 tick:'M4 12l5 5L20 6',
 again:'M3 11a9 9 0 1 1 2 7M3 5v6h6',
 star:'m12 2 3.1 6.4 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z',
 speaker:'M11 4 5 9H2v6h3l6 5zM15 9q3 3 0 6M18 5q7 7 0 14',
 flip:'M3 11a9 9 0 0 1 15-6l3 3m0-5v5h-5M21 13a9 9 0 0 1-15 6l-3-3m0 5v-5h5',
 search:'M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0M16 16l6 6',
 edit:'M4 16 17 3q1-1 3 1t1 3L8 20l-5 1zM15 5l4 4',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7'
};
function icon(key) {
 return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[key]}"/></svg>`;
}
document.querySelectorAll('[data-icon]').forEach(i => i.outerHTML=icon(i.dataset.icon));
function closeMenu(){
 $('menuItems').hidden=true;
 $('menuToggle').setAttribute('aria-expanded','false');
}
$('menuToggle').onclick=()=>{
 const open=$('menuItems').hidden;
 $('menuItems').hidden=!open;
 $('menuToggle').setAttribute('aria-expanded',String(open));
};
document.addEventListener('click',e=>{if(!$('appMenu').contains(e.target))closeMenu()});
$('appMenu').addEventListener('focusout',e=>{if(!$('appMenu').contains(e.relatedTarget))closeMenu()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape' && !$('menuItems').hidden){
  closeMenu();
  $('menuToggle').focus();
  e.preventDefault();
 }
});
$('about').onclick=()=>{
 closeMenu();
 $('aboutDialog').showModal();
};
$('aboutDialog').addEventListener('close',()=>$('menuToggle').focus());
const codes=['is','de'];
const nameOf=i=>['Isländisch','Deutsch'][i];
const flags={
 is:'<path fill="#02529c" d="M0 0h30v20H0z"/><path stroke="white" stroke-width="4.5" d="M9 0v20M0 10h30"/><path stroke="#dc1e35" stroke-width="2.3" d="M9 0v20M0 10h30"/>',
 de:'<path d="M0 0h30v7H0z"/><path fill="#e32" d="M0 7h30v7H0z"/><path fill="#fc3" d="M0 14h30v6H0z"/>'
};
const examples=[
 ['fjall','Berg'],['ferð','Reise'],['skógur','Wald'],['sólarupprás','Sonnenaufgang'],
 ['á','Fluss'],['ævintýri','Abenteuer'],['stöðuvatn','See'],['ský','Wolke'],
 ['dalur','Tal'],['engi','Wiese'],['foss','Wasserfall'],['sjóndeildarhringur','Horizont']
];
const key='wortly.v1';
let timer;
function notify(message){
 clearTimeout(timer);
 $('toast').textContent=message;
 timer=setTimeout(()=>$('toast').textContent='',3200);
}
function freshRound(cards){
 return {queue:cards.map(c=>c.id),again:[]};
}
function initial(){
 const cards=examples.map((pair,id)=>({pair,id,sample:true}));
 return {cards,langs:codes,direction:0,rounds:[freshRound(cards),freshRound(cards)]};
}
function load(){
 try{
  const saved=JSON.parse(localStorage.getItem(key));
  if(!saved)return initial();
  // The old shared round belongs to the last selected direction.
  if(!saved.rounds){
   saved.rounds=[freshRound(saved.cards),freshRound(saved.cards)];
   saved.rounds[saved.direction]={queue:saved.queue,again:saved.again};
   delete saved.queue;
   delete saved.again;
  }
  // Only replace the original examples. Keep edited cards and user progress.
  if(saved.langs[0]!=='is'){
   for(const c of saved.cards){
    if(!c.sample || !examples[c.id])continue;
    c.pair=examples[c.id];
    for(const round of saved.rounds){
     if(!round.queue.includes(c.id))round.queue.push(c.id);
    }
   }
   saved.langs=codes;
  }
  return saved;
 }
 catch{notify('Speicher nicht verfügbar. Änderungen gelten nur bis zum Neuladen.');return initial()}
}
const state=load();
let flipped=false, onlyStars=false;
function save(){
 try{localStorage.setItem(key,JSON.stringify(state));return true}
 catch{notify('Speichern fehlgeschlagen. Die Änderungen sind nur vorübergehend verfügbar.');return false}
}
const round=()=>state.rounds[state.direction];
const current=()=>state.cards.find(c=>c.id===round().queue[0]);
const inLibrary=()=>location.hash==='#vokabeln';
function render(){
 $('learn').hidden=inLibrary();
 $('words').hidden=!inLibrary();
 $('learnLink').classList.toggle('active',!inLibrary());
 $('wordsLink').classList.toggle('active',inLibrary());
 if(inLibrary()) renderList();
 else renderRound();
}
function renderRound(){
 const card=current(), n=state.cards.length, d=state.direction;
 const short=window.innerWidth<435;
 const label=i=>short?codes[i].toUpperCase():nameOf(i);
 $('direction').innerHTML=label(d)+icon('arrow')+label(1-d);
 $('direction').setAttribute('aria-label',`Von ${nameOf(d)} nach ${nameOf(1-d)} lernen. Lernrichtung wechseln`);
 $('session').hidden=!card;
 $('end').hidden=!!card;
 $('shuffle').hidden=round().queue.length<2;
 $('resetProgress').hidden=!n;
 if(!card){
  $('endTitle').textContent=n?'Runde geschafft!':'Deine erste Karte';
  $('summary').textContent=n?`Du hast alle ${n} ${n===1?'Vokabel':'Vokabeln'} gewusst.`:'Füge eine Vokabel hinzu, um mit dem Lernen zu beginnen.';
  $('restart').textContent=n?'Neue Runde':'Vokabel hinzufügen';
  return;
 }
 const done=n-round().queue.length, retry=round().again.length, seen=done+retry;
 $('position').innerHTML=seen===n?'Wiederholung':`Karte ${seen+1} <span>von ${n}</span>`;
 $('known').textContent=done+' gewusst';
 $('repeat').textContent=retry+' nochmal';
 $('progress').style.width=Math.min(100,(seen+1)/n*100)+'%';
 const side=flipped?1-d:d, lang=codes[side];
 $('language').innerHTML=(flags[lang]?`<svg class="flag" viewBox="0 0 30 20" preserveAspectRatio="none">${flags[lang]}</svg>`:'')+nameOf(side);
 $('star').setAttribute('aria-pressed',!!card.star);
 $('star').title=card.star?'Markierung entfernen':'Vokabel merken';
 $('word').textContent=card.pair[side];
 $('word').lang=lang;
 preparePronunciation(lang,card.pair[side]);
 $('flip').hidden=flipped;
 $('grade').hidden=!flipped;
 $('hint').innerHTML=flipped?'<kbd>←</kbd> Nochmal &nbsp; <kbd>→</kbd> Gewusst':'<kbd>Leertaste</kbd> zum Umdrehen';
 fitWord();
}
function fitWord(){
 const el=$('word');
 el.style.fontSize='';
 let size=parseFloat(getComputedStyle(el).fontSize);
 while(size>15 && (el.clientHeight>$('card').clientHeight*.37 || el.scrollWidth>el.clientWidth)){
  el.style.fontSize=(size-=2)+'px';
 }
}
function nextFace(){
 stopPronunciation();
 renderRound();
 $('word').classList.remove('reveal');
 void $('word').offsetWidth;
 $('word').classList.add('reveal');
}
function flip(){
 flipped=!flipped;
 nextFace();
}
function grade(known){
 if(!flipped)return;
 const id=round().queue.shift();
 round().again=round().again.filter(i=>i!==id);
 if(!known){round().queue.push(id);round().again.push(id)}
 flipped=false;
 save();
 nextFace();
}
function start(){
 state.rounds[state.direction]=freshRound(state.cards);
 flipped=false;
 save();
 render();
}
$('flip').onclick=$('surface').onclick=flip;
$('right').onclick=()=>grade(true);
$('wrong').onclick=()=>grade(false);
$('restart').onclick=()=>state.cards.length?start():editor();
$('resetProgress').onclick=()=>{
 const d=state.direction;
 modal('Lernerfolg zurücksetzen?',
  `<p>Für ${nameOf(d)} → ${nameOf(1-d)} werden alle Karten wieder als ungelernt eingeordnet. Du beginnst diese Lernrichtung von vorn.</p>
  <p>Deine Vokabeln, Markierungen und der Lernerfolg in der anderen Richtung bleiben erhalten.</p>`,
  'Zurücksetzen',()=>{state.rounds[d]=freshRound(state.cards)},{danger:true});
};
$('shuffle').onclick=()=>{
 const q=round().queue, old=q[0];
 for(let i=q.length-1;i>0;i--){
  const j=Math.floor(Math.random()*(i+1));
  [q[i],q[j]]=[q[j],q[i]];
 }
 if(q[0]===old)q.push(q.shift());
 flipped=false;
 save();
 nextFace();
 notify('Verbleibende Karten gemischt');
};
let pronunciation=0, player=null, audioURL=null, preparedKey='', preparedAudio=null;
function stopPronunciation(){
 pronunciation++;
 window.speechSynthesis?.cancel();
 if(player){player.pause();player.removeAttribute('src');player.load();player=null}
 if(audioURL){URL.revokeObjectURL(audioURL);audioURL=null}
}
function preparePronunciation(lang,text){
 const key=JSON.stringify([lang,text]);
 if(preparedKey===key)return;
 preparedKey=key;
 preparedAudio=lang==='is'?WortlyAudio.get('is-IS',text).catch(()=>null):Promise.resolve(null);
}
function systemPronunciation(lang,text,token){
 if(token!==pronunciation)return;
 const fallback=()=>{if(token===pronunciation)notify('Für diese Sprache ist keine Stimme verfügbar.')};
 if(!window.speechSynthesis)return fallback();
 const voices=speechSynthesis.getVoices();
 const voice=voices.find(v=>v.lang.toLowerCase().split(/[-_]/)[0]===lang);
 if(voices.length && !voice)return fallback();
 const speech=new SpeechSynthesisUtterance(text);
 speech.lang=lang==='is'?'is-IS':'de-DE';
 if(voice)speech.voice=voice;
 speech.rate=.88;
 speech.onerror=e=>{if(!['interrupted','canceled'].includes(e.error))fallback()};
 speechSynthesis.speak(speech);
}
$('listen').onclick=async()=>{
 stopPronunciation();
 const token=pronunciation, lang=$('word').lang, text=$('word').textContent;
 preparePronunciation(lang,text);
 const blob=await preparedAudio;
 if(token!==pronunciation)return;
 if(!blob)return systemPronunciation(lang,text,token);
 audioURL=URL.createObjectURL(blob);
 const audio=player=new Audio(audioURL);
 let failed=false;
 const fallback=()=>{
  if(failed || token!==pronunciation)return;
  failed=true;
  stopPronunciation();
  systemPronunciation(lang,text,pronunciation);
 };
 audio.onerror=fallback;
 audio.onended=()=>{if(token===pronunciation)stopPronunciation()};
 try{await audio.play()}catch{fallback()}
};
$('star').onclick=()=>{
 const c=current();
 c.star=!c.star;
 save();
 renderRound();
 notify(c.star?'Unter „Vokabeln“ gemerkt':'Markierung entfernt');
};
document.addEventListener('keydown',e=>{
 if(inLibrary()||!$('menuItems').hidden||document.querySelector('dialog[open]')||!current()||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
 if(e.code==='Space'){
  if(e.target.closest('button,a') && e.target.matches(':focus-visible') && !['flip','surface'].includes(e.target.id))return;
  e.preventDefault();flip();
 }else if(flipped && ['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();grade(e.key==='ArrowRight');
 }
});
window.onresize=()=>{if(!inLibrary())renderRound()};
window.onhashchange=()=>{$('toast').textContent='';stopPronunciation();render()};

function renderList(){
 const q=$('query').value.trim().normalize().toLowerCase();
 $('favorites').setAttribute('aria-pressed',onlyStars);
 $('count').textContent=state.cards.length;
 $('first').textContent=nameOf(0);
 $('second').textContent=nameOf(1);
 $('clear').hidden=!state.cards.some(c=>c.sample);
 $('practice').hidden=!state.cards.length;
 $('export').disabled=!state.cards.length;
 $('list').replaceChildren();
 for(const c of state.cards){
  if((onlyStars&&!c.star)||!c.pair.some(s=>s.normalize().toLowerCase().includes(q)))continue;
  const row=document.createElement('div');
  row.className='item';
  for(const [i,s] of c.pair.entries()){
   const el=document.createElement('span');
   el.textContent=s;
   el.lang=codes[i];
   row.append(el);
  }
  const controls=document.createElement('div');
  controls.className='group';
  for(const [type,title,fn] of [
   ['star','Merken',()=>{c.star=!c.star;save();renderList()}],
   ['edit','Bearbeiten',()=>editor(c)],
   ['trash','Löschen',()=>remove(c)]
  ]){
   const btn=document.createElement('button');
   btn.innerHTML=icon(type);
   btn.title=title;
   btn.setAttribute('aria-label',title+' – '+c.pair[0]);
   btn.onclick=fn;
   if(type==='star')btn.setAttribute('aria-pressed',!!c.star);
   controls.append(btn);
  }
  row.append(controls);
  $('list').append(row);
 }
 if(!$('list').childElementCount){
  $('list').innerHTML='<p>'+(state.cards.length?'Keine passenden Vokabeln gefunden.':'Noch keine Vokabeln. Lege deine erste Karte an.')+'</p>';
 }
}
$('favorites').onclick=()=>{onlyStars=!onlyStars;renderList()};
$('query').oninput=renderList;
$('practice').onclick=()=>{
 if(!current())start();
 location.hash='lernen';
};
function modal(title,content,submit,fn,{danger=false,repeat=false}={}){
 let added=0;
 $('cancel').textContent=repeat?'Schließen':'Abbrechen';
 $('dialog').oncancel=null;
 $('dialog').onclick=repeat?null:e=>{
  if(e.target===$('dialog') && !$('dialog').matches(':hover'))$('dialog').close();
 };
 $('save').disabled=false;
 $('modalTitle').textContent=title;
 $('fields').innerHTML=content;
 $('save').textContent=submit;
 $('save').classList.toggle('danger',danger);
 $('form').onsubmit=e=>{
  e.preventDefault();
  if(fn()===false)return;
  if(!repeat)$('dialog').close();
  flipped=false;
  stopPronunciation();
  const saved=save();
  render();
  if(repeat){
   added++;
   $('form').reset();
   $('input0').focus();
   const status=$('entryStatus');
   status.classList.toggle('error',!saved);
   status.textContent=saved
    ? (added===1?'1 Vokabel gespeichert.':added+' Vokabeln gespeichert.')
    : 'Speichern fehlgeschlagen. Die Eingaben bleiben nur bis zum Neuladen erhalten.';
  }
 };
 $('dialog').showModal();
 $('fields').querySelector('input,select')?.focus();
}
$('close').onclick=$('cancel').onclick=()=>$('dialog').close();
function editor(c){
 const letters=Array.from('áéíóúýðþæö',letter=>`<button type="button" tabindex="-1" lang="is">${letter}</button>`).join('');
 const fields=`<label class="field">Isländisch<input id="input0" required maxlength="80" autocomplete="off" autocapitalize="none" lang="is"></label>
 <div id="letters" role="group" aria-label="Isländische Buchstaben">${letters}</div>
 <label class="field">Deutsch<input id="input1" required maxlength="80" autocomplete="off" lang="de"></label>
 ${c?'':'<div id="entryStatus" role="status">Mit Enter speichern und weitermachen.</div>'}`;
 modal(c?'Vokabel bearbeiten':'Neue Vokabel',fields,c?'Speichern':'Hinzufügen',()=>{
  const pair=[0,1].map(i=>$('input'+i).value.trim().normalize());
  const invalid=pair.indexOf('');
  if(invalid>=0){
   const input=$('input'+invalid);
   input.value='';input.reportValidity();return false;
  }
  const card=c || {id:Date.now(),pair};
  if(c){
   c.pair=pair;
   c.sample=false;
  }else{
   state.cards.unshift(card);
  }
  for(const round of state.rounds){
   round.queue=round.queue.filter(id=>id!==card.id);
   round.again=round.again.filter(id=>id!==card.id);
   round.queue.unshift(card.id);
  }
  $('query').value='';
  onlyStars=false;
  if(c)notify('Vokabel gespeichert');
 },{repeat:!c});
 $('letters').onclick=e=>{
  if(e.target.tagName!=='BUTTON')return;
  const input=$('input0');
  input.focus();
  if(input.value.length>=input.maxLength && input.selectionStart===input.selectionEnd)return;
  const letter=e.target.textContent;
  input.setRangeText(e.shiftKey?letter.toUpperCase():letter,input.selectionStart,input.selectionEnd,'end');
 };
 if(c)c.pair.forEach((s,i)=>$('input'+i).value=s);
}
$('new').onclick=()=>editor();
function remove(c){
 modal(c?'Vokabel löschen?':'Beispielkarten entfernen?','<p id="question"></p>','Löschen',()=>{
  const ids=new Set(state.cards.filter(x=>c?x===c:x.sample).map(x=>x.id));
  state.cards=state.cards.filter(x=>!ids.has(x.id));
  for(const round of state.rounds){
   round.queue=round.queue.filter(id=>!ids.has(id));
   round.again=round.again.filter(id=>!ids.has(id));
  }
  notify(c?'Vokabel gelöscht':'Beispielkarten entfernt');
 },{danger:true});
 $('question').textContent=c?'„'+c.pair.join(' – ')+'“ wird dauerhaft gelöscht.':'Alle unveränderten Beispielkarten werden gelöscht. Deine eigenen und bearbeiteten Karten bleiben erhalten.';
}
$('clear').onclick=()=>remove();
$('direction').onclick=()=>{
 state.direction=1-state.direction;
 flipped=false;
 save();
 nextFace();
};
// Escape spreadsheet formulas and preserve literal leading apostrophes.
function csvCell(value){
 const safe=value.replace(/^[=+@'\-]/,"'$&");
 return '"'+safe.replaceAll('"','""')+'"';
}
$('export').onclick=()=>{
 const rows=state.cards.map(c=>[...c.pair,c.star?'Ja':'Nein'].map(csvCell).join(';'));
 const csv='\uFEFFIsländisch;Deutsch;Gemerkt\r\n'+rows.join('\r\n')+'\r\n';
 const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');
 link.href=url;
 link.download='Wortly-Islaendisch-Deutsch.csv';
 document.body.append(link);
 link.click();
 link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),30000);
};

// One record per line, like the two single-line fields in the card editor.
function readRow(line,separator,number){
 const fields=[];
 let field='', quoted=false, closed=false;
 const invalid=()=>new Error(`Zeile ${number} enthält ungültige Anführungszeichen.`);
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(quoted){
   if(ch!=='"')field+=ch;
   else if(line[i+1]==='"'){field+='"';i++}
   else{quoted=false;closed=true}
  }else if(ch===separator){
   fields.push(field.trim());
   field='';closed=false;
  }else if(closed){
   if(ch.trim())throw invalid();
  }else if(ch==='"'){
   if(field.trim())throw invalid();
   field='';quoted=true;
  }else field+=ch;
 }
 if(quoted)throw invalid();
 fields.push(field.trim());
 return fields;
}
function parseList(text,existing=state.cards){
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n?|\n/);
 const first=lines.findIndex(line=>line.trim());
 if(first===-1)throw new Error('Die Datei ist leer.');
 const separator=lines[first].replace(/"(?:[^"]|"")*"/g,'').match(/[;,\t]/)?.[0];
 if(!separator)throw new Error('Bitte trenne Isländisch und Deutsch mit Semikolon, Komma oder Tabulator.');
 const cards=[], seen=new Set();
 let duplicates=0, header=false;
 for(const c of existing)seen.add(JSON.stringify(c.pair.map(s=>s.normalize())));
 for(let i=first;i<lines.length;i++){
  if(!lines[i].trim())continue;
  const fields=readRow(lines[i],separator,i+1);
  const [a,b,mark='']=fields.map(s=>s.toLowerCase());
  if(fields.length<2 || fields.length>3 || !a || !b){
   throw new Error(`Zeile ${i+1} braucht ein Wort und eine Übersetzung. Nur „Gemerkt“ ist als dritte Spalte möglich.`);
  }
  if(i===first){
   if(a==='deutsch' && b==='isländisch')throw new Error('Bitte stelle die isländische Spalte vor die deutsche.');
   if((a==='isländisch' && b==='deutsch') || (a==='wort' && b==='übersetzung')){
    header=true;
    if(mark && mark!=='gemerkt')throw new Error('Die dritte Spalte muss „Gemerkt“ heißen.');
    continue;
   }
  }
  if(!['','ja','nein','1','0','true','false'].includes(mark)){
   throw new Error(`Bitte verwende in Zeile ${i+1} für „Gemerkt“ den Wert „Ja“ oder „Nein“.`);
  }
  const pair=fields.slice(0,2).map(s=>(header?s.replace(/^'(?=[=+@'\-])/,''):s).normalize());
  if(pair.some(s=>s.length>80 || /[\0\uFFFD]/.test(s))){
   throw new Error(`Bitte prüfe Zeile ${i+1}. Pro Feld sind maximal 80 Zeichen in UTF-8 möglich.`);
  }
  const id=JSON.stringify(pair);
  if(seen.has(id)){duplicates++;continue}
  const card={pair,star:['ja','1','true'].includes(mark)};
  cards.push(card);
  seen.add(id);
 }
 if(!cards.length && !duplicates)throw new Error('Die Datei enthält keine Vokabeln.');
 return {cards,duplicates};
}
$('import').onclick=()=>{
 let incoming=null, selection=0, busy=false;
 modal('Vokabeln importieren',`
  <p>Wähle eine CSV-Datei in UTF-8 oder ein Wortly-Audio-ZIP (<a href="https://epperleinberlin.name/wortly/Wortly-Audio.zip" download>Download</a>). Die erste Spalte enthält Isländisch, die zweite Deutsch. „Gemerkt“ ist optional. Vorhandene Karten und ihr Lernstand bleiben erhalten.</p>
  <p>Ein Audio-ZIP ergänzt außerdem lokale isländische Aufnahmen und ersetzt vorhandene Aufnahmen für denselben Text. Audio ist nicht im CSV-Export enthalten; bewahre das ZIP auf.</p>
  <input id="csvFile" type="file" accept=".csv,.tsv,.txt,.zip,text/csv,application/zip" aria-label="CSV-Datei oder Audio-ZIP auswählen">
  <div id="report" role="status"></div>`,'Importieren',()=>false);
 const fileInput=$('csvFile'), report=$('report'), submit=$('save');
 const active=()=>fileInput.isConnected && $('dialog').open;
 submit.disabled=true;
 $('dialog').oncancel=e=>{if(busy)e.preventDefault()};
 $('dialog').onclick=e=>{
  if(!busy && e.target===$('dialog') && !$('dialog').matches(':hover'))$('dialog').close();
 };
 $('form').onsubmit=async e=>{
  e.preventDefault();
  if(busy || !incoming || !active())return;
  busy=true;
  for(const el of [fileInput,submit,$('cancel'),$('close')])el.disabled=true;
  try{
   if(incoming.audio.length){
    report.textContent='Audio wird gespeichert …';
    try{await WortlyAudio.store(incoming.audio)}
    catch{throw new Error('Audio konnte nicht gespeichert werden. Prüfe den verfügbaren Gerätespeicher und die Browsereinstellungen. Es wurden keine neuen Karten übernommen.')}
   }
   const cards=incoming.cards, occupied=new Set(state.cards.map(c=>c.id));
   let id=Date.now();
   for(const c of cards){
    while(occupied.has(id))id--;
    c.id=id--;occupied.add(c.id);
   }
   state.cards=cards.concat(state.cards);
   for(const round of state.rounds)round.queue=cards.map(c=>c.id).concat(round.queue);
   onlyStars=false;
   $('query').value='';
   flipped=false;
   stopPronunciation();
   preparedKey='';
   const saved=!cards.length || save();
   if(saved){
    $('dialog').close();
    notify(`${cards.length} neue Vokabeln importiert`+(incoming.audio.length?`, ${incoming.audio.length} Aufnahmen gespeichert.`:'.'));
   }else{
    $('cancel').textContent='Schließen';
    report.className='error';
    report.textContent=(incoming.audio.length?'Audio wurde gespeichert. ':'')+'Die neuen Karten sind nur bis zum Neuladen verfügbar, weil die Kartenspeicherung fehlgeschlagen ist. Sichere sie als CSV.';
   }
   incoming=null;
   render();
  }catch(error){
   report.className='error';report.textContent=error.message;
  }finally{
   busy=false;
   for(const el of [fileInput,$('cancel'),$('close')])el.disabled=false;
   submit.disabled=!incoming;
  }
 };
 fileInput.onchange=async()=>{
  const file=fileInput.files[0], selected=++selection;
  const check=()=>{if(!active() || selection!==selected)throw new Error('Dateiprüfung abgebrochen.')};
  incoming=null;
  submit.disabled=true;
  report.className='';
  report.textContent=file?'Datei wird geprüft …':'';
  if(!file)return;
  try{
   const isZip=/\.zip$/i.test(file.name) || ['application/zip','application/x-zip-compressed'].includes(file.type);
   const result=isZip
    ?await WortlyAudio.readPackage(file,parseList,check)
    :{...parseList(await file.text()),audio:[]};
   check();
   incoming=result;
   const {cards,duplicates,audio}=result;
   report.textContent=`${cards.length} neue Vokabeln. ${duplicates} Duplikate werden übersprungen.`;
   if(audio.length)report.textContent+=` ${audio.length} Aufnahmen werden gespeichert und ersetzen vorhandene Aufnahmen für denselben Text.`;
   const preview=document.createElement('div');
   preview.className='preview';
   for(const card of cards.slice(0,3)){
    const row=document.createElement('div');
    for(const word of card.pair){
     const cell=document.createElement('span');
     cell.textContent=word;
     row.append(cell);
    }
    preview.append(row);
   }
   if(cards.length)report.append(preview);
   submit.disabled=!cards.length&&!audio.length;
  }catch(error){
   if(!active() || selection!==selected)return;
   report.className='error';
   report.textContent=error instanceof DOMException?'Die Datei konnte nicht gelesen werden oder ist kein gültiges UTF-8.':error.message;
  }
 };
};

render();
document.fonts.ready.then(()=>{if(!inLibrary()&&current())fitWord()});
