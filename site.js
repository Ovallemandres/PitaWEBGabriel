import {defaultRates,estimate,loadRates,money,number,validRates} from './tariffs.js';
import {mountParcel} from './parcel.js?v=20261202-box-layout';
import {mountGlobe} from './globe.js?v=20261202';

const form=document.querySelector('#quote'), fields=form.elements;
const state=fields.state, city=fields.city, locations=window.VENEZUELA_ESTADOS_CIUDADES;
const subtotal=document.querySelector('#total'), detail=document.querySelector('#breakdown');
const link=document.querySelector('#send-quote'), note=document.querySelector('#tariff-note');
const cacheKey='plexus-published-tariffs';
let rates=defaultRates, active=false;
try{const cached=JSON.parse(localStorage.getItem(cacheKey));if(validRates(cached))rates=cached}catch{/* Storage may be unavailable. */}
function options(select,values,placeholder){
  select.replaceChildren(new Option(placeholder,''));
  for(const name of values)select.add(new Option(name,name));
}
options(state,Object.keys(locations).sort((a,b)=>a.localeCompare(b,'es')),'Selecciona un estado');
function cities(){options(city,locations[state.value]||[],'Selecciona una ciudad')}
cities();
function destination(){
  const home=fields.delivery.value==='home';
  document.querySelector('#destination').hidden=!home;
  state.required=city.required=home;
  state.disabled=city.disabled=!home;
}
destination();
function render(){
  const dims={};
  for(const name of ['length','width','height','weight']){
    const input=fields.namedItem(name), value=input.value.trim().replace(',','.');
    dims[name]=Number(value);
    input.setCustomValidity(!value||(/^\d*\.?\d+$/.test(value)&&dims[name]>0&&Number.isFinite(dims[name]))?'':'Escribe un número mayor que cero.');
  }
  link.hidden=true;link.removeAttribute('href');
  subtotal.textContent='—';
  detail.textContent='Ingresa las medidas y el peso para calcular.';
  if(!active||!form.checkValidity())return;
  let q;
  try{q=estimate(dims,rates)}catch(error){detail.textContent=error.message;return}
  const home=fields.delivery.value==='home';
  const volume='Volumen: '+number(q.volume,6)+' m³. Facturable: '+number(q.billed,6)+' m³.';
  const delivery=home?'Domicilio en '+city.value+', '+state.value+'. Recargo por confirmar.':'Retiro en el almacén de Valencia.';
  const cost=q.special?'Carga especial ('+number(q.density,1)+' kg/m³). Solicita revisión con un asesor.':'Tarifa: '+money(q.rate)+'/m³. Flete base: '+money(q.total)+'.';
  subtotal.textContent=q.special?'Por cotizar':money(q.total);
  detail.textContent=volume+' '+(q.special?cost:'Tarifa: '+money(q.rate)+'/m³.')+' '+delivery;
  const message=['Hola, Plexus. Quiero cotizar un envío marítimo de China a Venezuela.',
    'Medidas (largo × ancho × alto): '+[dims.length,dims.width,dims.height].map(n=>number(n,6)).join(' × ')+' cm.',
    'Peso: '+number(dims.weight,6)+' kg.',volume,cost,delivery].join('\n');
  link.href='https://wa.me/584144717717?text='+encodeURIComponent(message);link.hidden=false;
}
form.addEventListener('input',render);
form.addEventListener('change',event=>{if(event.target===state)cities();destination();render()});
form.addEventListener('submit',event=>{event.preventDefault();active=true;render()});
async function sync(){
  try{
    const published=await loadRates();rates=published;note.textContent='';
    try{localStorage.setItem(cacheKey,JSON.stringify(published))}catch{/* Storage is optional. */}
  }catch{note.textContent='Tarifas de referencia. Confirma el importe final con tu asesor.'}
  render();
}
sync();
addEventListener('pageshow',event=>{if(event.persisted)sync()});
const sections=[...document.querySelectorAll('.screen')], links=[...document.querySelectorAll('.masthead nav a')];
function updateNav(){
  const middle=innerHeight*.5;
  const current=sections.findLast(section=>section.getBoundingClientRect().top<=middle)||sections[0];
  for(const a of links){if(a.hash==='#'+current.id)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')}
}
addEventListener('scroll',updateNav,{passive:true});
updateNav();

const fullPageWheel=matchMedia('(min-width: 900px) and (min-height: 750px) and (prefers-reduced-motion: no-preference)');
let wheelDirection=0, lastWheelTime=-Infinity, wheelTravel=0, movedPage=false;
function scrollToAdjacentSection(event){
  if(event.defaultPrevented||!event.cancelable||event.ctrlKey||event.shiftKey||
    event.target.closest?.('select,textarea,[contenteditable]')||Math.abs(event.deltaY)<=Math.abs(event.deltaX))return;
  const direction=Math.sign(event.deltaY);
  if(direction!==wheelDirection||event.timeStamp-lastWheelTime>150){
    wheelTravel=0;
    movedPage=false;
  }
  wheelDirection=direction;
  lastWheelTime=event.timeStamp;
  if(movedPage){event.preventDefault();return}

  const index=Math.max(0,sections.findLastIndex(section=>section.getBoundingClientRect().top<=1));
  const current=sections[index].getBoundingClientRect();
  const atStart=current.top>=-1;
  // Let taller sections scroll normally until the next screen is reachable.
  if(current.height>innerHeight+1&&(direction>0?current.bottom>innerHeight+1:!atStart))return;
  const next=sections[direction<0&&!atStart?index:index+direction];
  if(!next)return;
  const bounds=next.getBoundingClientRect();
  const offset=direction<0&&atStart?Math.max(bounds.top,bounds.bottom-innerHeight):bounds.top;
  event.preventDefault();
  wheelTravel+=Math.abs(event.deltaY)*(event.deltaMode===1?16:event.deltaMode===2?innerHeight:1);
  if(wheelTravel<24)return;
  movedPage=true;
  scrollBy({top:offset,behavior:'smooth'});
}
function setWheelNavigation(){
  removeEventListener('wheel',scrollToAdjacentSection);
  movedPage=false;
  wheelTravel=0;
  if(fullPageWheel.matches)addEventListener('wheel',scrollToAdjacentSection,{passive:false});
}
fullPageWheel.addEventListener('change',setWheelNavigation);
setWheelNavigation();

const film=document.querySelector('#staff-video');
const filmButton=document.querySelector('#film-toggle');
const motionSetting=matchMedia('(prefers-reduced-motion: reduce)');
let filmEnabled=!motionSetting.matches, filmVisible=false;
function updateFilm(){
  if(!filmEnabled||!filmVisible||document.hidden){film.pause();return}
  if(!film.hasAttribute('src'))film.src=film.dataset.src;
  film.play().catch(()=>{filmButton.textContent='Reproducir vídeo'});
}
film.addEventListener('play',()=>{filmButton.textContent='Pausar vídeo'});
film.addEventListener('pause',()=>{filmButton.textContent='Reproducir vídeo'});
filmButton.addEventListener('click',()=>{filmEnabled=film.paused;updateFilm()});
motionSetting.addEventListener('change',()=>{filmEnabled=!motionSetting.matches;updateFilm()});
new IntersectionObserver(([entry])=>{filmVisible=entry.isIntersecting;updateFilm()},{threshold:0}).observe(film);
document.addEventListener('visibilitychange',updateFilm);
mountGlobe();
mountParcel().catch(()=>{/* The local product photograph remains visible. */});
