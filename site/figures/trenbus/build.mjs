// Figure: enerjisiz süreklilik sehpası. Seçilen damarın iki ölçüm noktası birlikte vurgulanır.
// Tabla, dört ayak, iki klemens yatağı, iki kablo tarağı, sekiz terminal, sekiz pul,
// sekiz vida, sekiz izole bilezik, sekiz test pedi, dört damar ve iki sıra sabitleme vidası.
import * as k from '../../anatomy/kit/iso-kit.mjs';
import { scene, writePages } from '../common.mjs';

const width = 720, height = 328;
const P = k.fitProjection([-172,172].flatMap(x => [-73,73].flatMap(y => [[x,y,-14],[x,y,30]])),
  width,height,{azimuth:76,elevation:40,pad:8});
const {R, A, G, box, disc, cable, finish, Ln} = scene(P);
const vertical = (x,y,z) => G.frameOf([x,y,z],[0,0,1],[1,0,0],[0,1,0]);
const pins = [
  ['BAT+', '#c23a2d', 'Sigortalı 2S besleme · 6,0–8,4 V'],
  ['CAN-H', '#dc9a16', 'CAN veri çifti · CAN-L ile birlikte bük'],
  ['CAN-L', '#3685ba', 'CAN veri çifti · CAN-H ile birlikte bük'],
  ['GND', '#53545b', 'Ortak dönüş · 4 numaralı uç']
];
for (const x of [-146,146]) for (const y of [-54,54]) {
  box('foot',[x-9,y-8,-14],[x+9,y+8,-8],{tone:'lo'},{r:3,meta:{ground:true}});
}
box('plate',[-172,-73,-8],[172,73,0],{tone:'lo'},{r:8,bevel:1.2,
  extra:Ln(k.planOutline({x:-167,y:-68,w:334,d:136,r:5},0,P),{tone:'lo'})});
for (const side of [-1,1]) {
  const x = side*120;
  box('carrier',[x-32,-62,0],[x+32,62,7],{tone:'mid'},{r:4,bevel:1});
  box('saddle',[side*62-6,-63,0],[side*62+6,63,12],{tone:'lo'},{r:2});
  for (const y of [-50,-26,0,26,50]) {
    box('guide',[side*62-5,y-2,12],[side*62+5,y+2,22],{tone:'mid'},{r:1});
  }
  for (const y of [-57,57]) {
    for (const [cx,z] of [[x,7],[side*62,12]]) {
      disc('bolt',vertical(cx,y,z),0,1.8,3,{tone:'hi'},
        {extra:Ln(k.lineOnTop([cx-2,y],[cx+2,y],z+1.8,P),{tone:'mid',free:true})});
    }
  }
}
for (let i=0;i<4;i++) {
  const y = (i-1.5)*26;
  for (const side of [-1,1]) {
    const x = side*120;
    box('terminal',[x-25,y-10,7],[x+25,y+10,23],{tone:'hi'},{r:2,bevel:.8});
    const axis = vertical(x+side*12,y,23);
    disc('washer',axis,0,1.5,7,{tone:'mid'});
    disc('screw',axis,1.5,4,5,{tone:'hi'}, {extra:Ln(k.lineOnTop([x+side*12-3,y],[x+side*12+3,y],27,P),{tone:'hi',free:true})});
    disc(`test${i}`,vertical(x-side*10,y,23),0,1.5,6,{tone:'hi'});
    disc(`ferrule${i}`,G.frameOf([side*95,y,18],[-side,0,0],[0,1,0],[0,0,1]),0,11,4.5,{tone:'hi'});
  }
  cable(`core${i}`,[[-84,y,18],[84,y,18]],3,{ends:[false,false],maxLength:22});
}
const svg = k.figureSvg({width,height,label:'İki sıra test terminali arasında dört ayrı iletken. Her sıra bir pin numarasına karşılık gelir.',body:[finish()]});
const style = `<style>
 .iso-stage.bus{cursor:default}.pinbar{display:flex;justify-content:center;gap:4px;flex-wrap:wrap}
 .pinbar button{font:600 clamp(11px,2.7vw,14px) system-ui;color:var(--anatomy-text);border:1px solid var(--anatomy-lo);background:var(--anatomy-paper);padding:9px 7px;cursor:pointer}
 .pinbar button[aria-pressed=true]{color:var(--anatomy-paper);background:var(--anatomy-strong)}
 .pinbar button:focus-visible{outline:2px solid var(--anatomy-text);outline-offset:2px}
 .bus .tb-body,.bus .iso-top{transition:fill .18s ease}.bus-note{font:13px system-ui;color:var(--anatomy-text);text-align:center;min-height:2.6em;margin:8px 0 0}
 ${pins.map(([,colour],i)=>`.bus [data-name^="core${i}"] .tb-body,.bus [data-name^="test${i}"] .iso-top{fill:${colour}}
 .bus[data-active="${i}"] [data-name^="test${i}"] .iso-top{stroke:var(--anatomy-strong);stroke-width:2px}
 .bus:not([data-active="${i}"]) [data-name^="core${i}"] .tb-body,.bus:not([data-active="${i}"]) [data-name^="test${i}"] .iso-top{fill:var(--anatomy-lo)}`).join('')}
 @media(prefers-reduced-motion:reduce){.bus .tb-body,.bus .iso-top{transition:none}}
 @media(max-width:560px){.iso .iso-plate-corner{font-size:10px!important}.pinbar button{padding:9px 4px}}
 </style>`;
const body = style + k.plateHtml({fig:'Şekil 5',title:'TrenBus · süreklilik',hint:'Bir pin seç',readout:'1 ↔ 1 · BAT+',
  keys:[{mark:'raised',label:'İki uçta aynı pin numarası'},{mark:'edge',label:'Diğer pinler arasında süreklilik olmamalı'}],
  caption:'Temsili ölçüm sehpası. Kablo iki araçtan da ayrılmıştır. Damarlar izlenebilsin diye açıldı; montajda CAN-H ve CAN-L birlikte bükülür. Renkler öneridir. Fiziksel fiş yönünü üreticinin çiziminden kontrol et.',
  body:`<div class="iso-stage bus" data-active="0">${svg}</div><div class="pinbar" role="group" aria-label="Ölçülecek pin">${pins.map(([name],i)=>`<button aria-pressed="${i===0}">${i+1} · ${name}</button>`).join('')}</div><p class="bus-note" role="status">${pins[0][2]}</p>`});
const live = `{
 const pins=${JSON.stringify(pins)};
 const buttons=[...document.querySelectorAll('.pinbar button')];
 function select(i){
   document.querySelector('.bus').dataset.active=i;
   buttons.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));
   document.querySelector('[data-readout]').textContent=(i+1)+' ↔ '+(i+1)+' · '+pins[i][0];
   document.querySelector('.bus-note').textContent=pins[i][2];
 }
 buttons.forEach((b,i)=>b.onclick=()=>select(i));
}`;
writePages('trenbus',{title:'TrenBus ara kablosu',body,live});
A.auditOrExit(R,P);
