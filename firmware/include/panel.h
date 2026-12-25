#pragma once
const char panel[] PROGMEM = R"HTML(<!doctype html><html lang="tr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>Tren · Kumanda</title>
<style>*{box-sizing:border-box}body{background:#efe6c8;color:#2b2616;max-width:520px;margin:auto;padding:16px;font:16px system-ui}h1{font-size:24px}h2{font-size:15px;margin-top:22px}button{background:#faf5e4;border:1px solid #665c40;min-height:50px;color:inherit;font:inherit;touch-action:manipulation}section{display:grid;grid-template-columns:1fr 1fr;gap:6px}section.three{grid-template-columns:1fr 1fr 1fr}button:disabled{opacity:.55}button.on{background:#e9b824}#stop{background:#a62225;color:white;width:100%;font-weight:700;position:sticky;top:6px;z-index:1}output{display:block;min-height:52px;padding:8px 0;font:14px monospace}#run{height:74px;background:#302a18;color:white;touch-action:none;user-select:none}input{width:100%}small{display:block;margin:16px 0}</style>
<style>#fleet{font:13px monospace;line-height:1.75;white-space:pre-line;background:#faf5e4;padding:10px;border:1px solid #d6caa3}img{width:100%;margin-top:8px}#msg{font-size:13px;min-height:20px;margin-top:8px}</style>
<h1>BD 2-4-0 · Ana kart</h1><button id="stop">DUR VE KİLİTLE</button><output id="state" aria-live="polite">Lokomotif bekleniyor</output>
<section><button data-a="A">Kilidi aç</button><button data-a="L" id="light">Vagon ışığı</button><button data-a="F">Ses çal</button><button data-a="C">Kamera</button><button data-a="M" id="steam">Buhar</button><button data-a="Z" id="wave">Radar düdüğü</button></section>
<svg id="radar" viewBox="-105 -105 210 112" hidden role="img" aria-label="Radar taraması"></svg>
<div id="msg" role="status"></div><img id="image" hidden alt="Gözlem kamerası">
<div id="tipper" hidden><h2>Damper</h2><section class="three"><button data-a="T" data-v="1">Sola dök</button><button data-a="T" data-v="0">Düzelt</button><button data-a="T" data-v="2">Sağa dök</button></section></div>
<h2>Makas</h2><section><button data-a="S" data-v="0">Ana hat</button><button data-a="S" data-v="1">Yan hat</button></section>
<h2>Geçit ve sinyal</h2><section><button data-a="B" data-v="1">Bariyer indir</button><button data-a="B" data-v="0">Bariyer kaldır</button><button data-a="R">Kırmızı</button><button data-a="G">Yeşil</button></section>
<h2><label for="speed">Motor komutu · <span id="percent">20</span>%</label></h2><input id="speed" type="range" min="5" max="70" step="5" value="20">
<section><button id="dir">Yön: ileri</button><button id="run" disabled>Basılı tut ve sür</button></section>
<h2>TrenBus · bağlı modüller</h2><div id="fleet">Düğümler aranıyor…</div>
<small>Model tren prototipi. Yeşil için iki konum doğrulaması gerekir. Makas ve bariyeri yalnız hat boşken değiştir. Fiziksel güç kesiciyi erişilebilir tut.</small>
<script>
const $=id=>document.getElementById(id),token='@TOKEN@';let sign=1,held=false,busy=false,seq=0,lit=false,valid=0;
let camera=false,host=0,steam=false,wave=false;
function drawRadar(echo){
 const box=$('radar');box.toggleAttribute('hidden',!echo.length);if(!echo.length)return;
 const at=(i,r)=>{const a=Math.PI*(1-i/18);return (Math.cos(a)*r).toFixed(1)+','+(-Math.sin(a)*r).toFixed(1)};
 box.innerHTML=[33,66,100].map(r=>'<path d="M-'+r+',0A'+r+','+r+' 0 0 1 '+r+',0" fill="none" stroke="#b0a37a"/>').join('')+
  echo.map((mm,i)=>mm?'<circle cx="'+at(i,Math.min(100,mm/13)).replace(',','" cy="')+'" r="4" fill="'+(mm<250?'#b3262a':'#c98a0b')+'"/>':'').join('')+
  '<path d="M-6,0L0,-10L6,0Z" fill="#2b2616"/><text x="102" y="6" text-anchor="end" font-size="7">1,3 m</text>';
}
function showModules(s){
 const nodes=s.nodes;
 const has=t=>nodes.some(m=>m[1]===t);
 const lines=nodes.map(([id,t,v])=>{
  const label=['','Yolcu · ışık','Ses · hoparlör','Batarya','Şarj','Gözlem','Radar','Damper'][t];
  const info=t===3?(v/1000).toFixed(2)+' V':t===4?['USB takılı değil','şarj oluyor','tamamlandı','hata'][v]:t===6?(v===65535?'sensör bulunamadı':v?'en yakın '+Math.round(v/10)+' cm':'yakında bir şey yok'):t===7?['düz','sola döküyor','sağa döküyor','kasa dönüyor'][v]:t===5?(v?'Wi-Fi hazır':'kamera bekleniyor'):t===1?(v?'açık':'kapalı'):'bağlı';
  return '#'+id+' '+label+' · '+info;
 });
 $('fleet').textContent=lines.join('\n')||'CAN modülü bulunamadı';
 camera=!!s.camera;host=nodes.find(m=>m[1]===5)?.[2]||0;
 steam=!!s.steam;wave=!!s.wave;drawRadar(s.echo||[]);$('tipper').hidden=!has(7);
 $('image').hidden=!camera||!host;
 if(!camera)$('image').removeAttribute('src');
 document.querySelectorAll('[data-a]').forEach(b=>{
  const k=b.dataset.a;
  b.disabled=k==='A'?(!s.online||!s.enable||!s.lock):s.lock||(k==='G'&&!s.ready)||('SB'.includes(k)&&s.green)||(k==='L'&&!has(1))||(k==='F'&&!has(2))||(k==='C'&&!host)||(k==='Z'&&!has(6))||(k==='T'&&(!has(7)||s.power!==0));
  b.classList.toggle('on',k==='S'?s.branch==+b.dataset.v:k==='T'?s.tip==+b.dataset.v:k==='B'?s.down==+b.dataset.v:k==='G'?s.green:k==='R'?!s.green:k==='L'?!!lit:k==='M'?steam:k==='Z'?wave:k==='C'&&camera);
 });
}
setInterval(()=>{if(camera&&host>1&&host<255&&!document.hidden&&$('image').complete)$('image').src='http://192.168.4.'+host+'/frame.jpg?t='+Date.now()},500);
async function send(a,v=0){
 if(busy && a==='H')return;
 const id=++seq;busy=true;
 try{
  const res=await fetch('/cmd',{method:'POST',headers:{'X-Tren':token},body:new URLSearchParams({a,v,n:id}),signal:AbortSignal.timeout(550)});
  if(!res.ok)throw Error();const s=await res.json(); if(id!==seq)return;
  valid=Date.now(); lit=s.light;
  $('state').textContent=[s.online?'Saha bağlı':'Saha yok',!s.enable?'Çekiş izni yok':s.lock?'Kilitli':s.green?'Yeşil':'Kırmızı',s.ready?'Konum doğrulandı':'Konum bekleniyor',s.power+'%'].join(' · ');
  $('run').disabled=!s.green||s.lock||!s.level;
  if($('run').disabled)held=false;
  showModules(s);
  if(a==='F')$('msg').textContent='Ses isteği · yerel dosya 0001';
  if(a==='X'||s.lock)$('msg').textContent='';
 }catch{if(id===seq){held=false;$('run').disabled=true;$('state').textContent='Bağlantı yok · tekrar açmak için sayfayı yenile';if(a!=='X')stop()}}finally{if(id===seq)busy=false}
}
function stop(){held=false;send('X')}
$('stop').onclick=stop;
document.querySelectorAll('[data-a]').forEach(b=>b.onclick=()=>send(b.dataset.a,b.id==='light'?+!lit:b.dataset.a==='C'?+!camera:b.id==='steam'?+!steam:b.id==='wave'?+!wave:+(b.dataset.v||0)));
$('speed').oninput=()=>{$('percent').textContent=$('speed').value};$('dir').onclick=()=>{if(!held){sign*=-1;$('dir').textContent=sign>0?'Yön: ileri':'Yön: geri'}};
const run=$('run');run.onpointerdown=e=>{if(!e.isPrimary||e.button!==0||run.disabled)return;run.setPointerCapture(e.pointerId);held=true;send('P',sign*$('speed').value)};
run.onpointerup=run.onpointercancel=run.onlostpointercapture=()=>{if(held){held=false;send('P',0)}};
window.onblur=window.onpagehide=stop;document.onvisibilitychange=()=>{if(document.hidden)stop()};
setInterval(()=>{if(document.hidden)return;if(held && Date.now()-valid>500)stop();else if(!busy)send(held?'P':'H',held?sign*$('speed').value:0)},160);
</script></html>)HTML";
