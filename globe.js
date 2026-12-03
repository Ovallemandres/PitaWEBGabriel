import {LAND, LAKES} from './assets/globe-land.js';
import {chinaRings} from './assets/china-outline.js';

const places={Nanjing:[118.8,32.06],Yiwu:[120.07,29.31],Enping:[112.31,22.18],Orlando:[-81.38,28.54],Doral:[-80.36,25.82],Valencia:[-68.0,10.16]};
const rad=Math.PI/180;
function unit([lon,lat]){
  return [Math.cos(lat*rad)*Math.cos(lon*rad),Math.sin(lat*rad),Math.cos(lat*rad)*Math.sin(lon*rad)];
}
const dot=(a,b)=>a.reduce((sum,n,i)=>sum+n*b[i],0);
function arc(a,b,t){
  const angle=Math.acos(Math.max(-1,Math.min(1,dot(a,b))));
  return a.map((v,i)=>(v*Math.sin((1-t)*angle)+b[i]*Math.sin(t*angle))/Math.sin(angle));
}
function landDots(){
  const mask=document.createElement('canvas');
  mask.width=360;mask.height=180;
  const ctx=mask.getContext('2d');
  for(const [polygons,operation] of [[LAND,'source-over'],[LAKES,'destination-out']]){
    ctx.globalCompositeOperation=operation;
    for(const shape of polygons)for(const shift of [-360,0,360]){
      ctx.beginPath();
      for(let i=0;i<shape.length;i+=2){const x=shape[i]+180+shift,y=90-shape[i+1];if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)}
      ctx.closePath();ctx.fill();
    }
  }
  const pixels=ctx.getImageData(0,0,360,180).data, result=[];
  for(let lat=-85;lat<86;lat+=2.8)for(let lon=-180;lon<180;lon+=2.8/Math.cos(lat*rad)){
    if(pixels[(Math.floor(90-lat)*360+Math.floor(lon+180))*4+3]>100)result.push(unit([lon,lat]));
  }
  return result;
}
// Schematic sea lanes. Dotted end legs join inland warehouses to the coast.
const panamaPacific = [-79.55, 8.90];
const panamaCaribbean = [-79.92, 9.37];
const seaLane = [[151,23],[176,22],[-158,17],[-132,12],[-106,8],[-84,5],
  [-80,6.2],[-79.35,8.25],panamaPacific,[-79.59,9.04],[-79.68,9.12],[-79.84,9.17],
  panamaCaribbean,[-79.75,10.25],[-76.1,12.45],[-72.4,13.25],[-70.4,13.05],[-68.65,11.7],[-68.02,10.52]];
const routes = {
  Nanjing: {via:['Nanjing','Orlando','Valencia'], mode:'Aéreo', points:[places.Nanjing,places.Orlando,places.Valencia]},
  Yiwu: {via:['Yiwu','Canal de Panamá','Valencia'],mode:'Marítimo',points:[places.Yiwu,[122.2,29.9],[124,29],[129.5,28],...seaLane,places.Valencia]},
  Enping: {via:['Enping','Canal de Panamá','Valencia'],mode:'Marítimo',points:[places.Enping,[112.4,21.6],[114.3,20.8],[119,20.9],[122.2,20.9],[129,20],...seaLane,places.Valencia]},
  Orlando: {via:['Orlando','Valencia'],mode:'Estados Unidos',points:[places.Orlando,places.Valencia]},
  Doral: {via:['Doral','Valencia'],mode:'Estados Unidos',points:[places.Doral,places.Valencia]}
};

// Sample by angular distance so the vessel travels smoothly through the canal.
function sampleRoute(points){
  const path=[], vectors=points.map(unit);
  for(let leg=1;leg<vectors.length;leg++){
    const a=vectors[leg-1], b=vectors[leg];
    const degrees=Math.acos(Math.max(-1,Math.min(1,dot(a,b))))/rad;
    const steps=Math.max(1,Math.ceil(degrees/1.4));
    for(let j=0;j<steps;j++)path.push(arc(a,b,j/steps));
  }
  path.push(vectors.at(-1));
  return path;
}

export function mountGlobe(){
  const canvas=document.querySelector('#globe'), ctx=canvas.getContext('2d');
  const select=document.querySelector('#route'), itinerary=document.querySelector('#itinerary'), button=document.querySelector('#pause-route');
  const dots=landDots(), borders=chinaRings.map(ring=>ring.map(unit));
  const paths=Object.entries(routes).map(([name,route])=>{
    const maritime=route.mode==='Marítimo', points=route.points;
    const transfers=maritime?[points.slice(0,2),points.slice(-2)].map(sampleRoute):[];
    return {name,path:sampleRoute(maritime?points.slice(1,-1):points),transfers};
  });
  const pins=Object.entries(places).map(([name,coordinates])=>({name,v:unit(coordinates)}));
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let lon=places.Nanjing[0], lat=places.Nanjing[1], focus=null, drag=null;
  let paused=motion.matches, visible=false, frame=0, previous=0, phase=0, holdUntil=0;

  function schedule(){if(!frame&&visible)frame=requestAnimationFrame(paint)}
  function paint(now){
    frame=0;
    const dt=previous?Math.max(0,Math.min(64,now-previous)):0;
    previous=now;
    if(focus){
      const u=Math.min(1,Math.max(0,(now-focus.start)/620)), ease=u*u*(3-2*u);
      lon=focus.lon+focus.dx*ease; lat=focus.lat+focus.dy*ease;
      if(u===1)focus=null;
    }else if(!paused&&!drag&&now>holdUntil)lon=(lon+dt*.0035)%360;
    if(!paused)phase+=dt;
    const size=Math.max(1,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,2)));
    if(canvas.width!==size||canvas.height!==size)canvas.width=canvas.height=size;
    ctx.setTransform(size/240,0,0,size/240,0,0);
    ctx.clearRect(0,0,240,240);
    const cl=Math.cos(lon*rad),sl=Math.sin(lon*rad),ct=Math.cos(lat*rad),st=Math.sin(lat*rad);
    function project([x,y,z]){
      const horizontal=x*cl+z*sl;
      return [120+110*(z*cl-x*sl),120-110*(y*ct-horizontal*st),horizontal*ct+y*st];
    }
    function circle([x,y],radius,color){ctx.fillStyle=color;ctx.beginPath();ctx.arc(x,y,radius,0,2*Math.PI);ctx.fill()}
    function stroke(points,back,color,width,dash=[]){
      ctx.beginPath();let pen=false;
      for(const [x,y,z] of points){
        if((z<0)!==back){pen=false;continue}
        if(pen)ctx.lineTo(x,y);else ctx.moveTo(x,y);
        pen=true;
      }
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.setLineDash(dash);ctx.stroke();ctx.setLineDash([]);
    }
    circle([120,120],111,'#245d54');
    ctx.fillStyle='#afcabb';ctx.beginPath();
    for(const v of dots){
      const [x,y,z]=project(v);
      if(z<=0)continue;
      ctx.moveTo(x+.8,y);ctx.arc(x,y,.8,0,2*Math.PI);
    }
    ctx.fill();
    for(const ring of borders){
      const outline=ring.map(project);
      if(outline.every(p=>p[2]>0)){
        ctx.beginPath();outline.forEach(([x,y],i)=>{if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
        ctx.fillStyle='rgba(249,248,239,.15)';ctx.fill();
      }
      stroke(outline,false,'#deeadc',.85);
    }
    const lines=paths.map(({name,path,transfers},i)=>({name,line:path.map(project),transfers:transfers.map(leg=>leg.map(project)),progress:(phase/(path.length*95)+i*.21)%1}));
    const ordered=lines.filter(l=>l.name!==select.value).concat(lines.find(l=>l.name===select.value));
    for(const back of [true,false])for(const {name,line,transfers} of ordered){
      const active=name===select.value;
      const color=back?'rgba(211,224,211,.36)':active?'#ffad36':'#eeeedd';
      stroke(line,back,color,back ? .8 : active ? 1.8 : 1.05,back?[2,3]:[]);
      for(const leg of transfers)stroke(leg,back,color,.9,[1,1.5]);
    }
    for(const {line,progress} of ordered){
      const idx=progress*(line.length-1),i=Math.floor(idx),t=idx-i;
      const a=line[i],b=line[i+1];
      if(a[2]>0)circle([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t],2.2,'#ffac33');
    }
    for(const {name,v} of pins){
      const p=project(v);
      if(p[2]>0)circle(p,name===select.value?3.3:2,'#ffad36');
    }
    function label(text,v,dx,dy,font){
      const [x,y,z]=project(v);
      if(z<.36)return;
      ctx.font=font;ctx.textAlign='center';ctx.lineJoin='round';ctx.strokeStyle='#245d54';ctx.lineWidth=2.7;
      ctx.strokeText(text,x+dx,y+dy);ctx.fillStyle='#f9f8ef';ctx.fillText(text,x+dx,y+dy);
    }
    label('CHINA',unit([99,39]),0,0,'bold 8px sans-serif');
    label(select.value,unit(places[select.value]),0,14,'bold 10px sans-serif');
    if(focus||!paused)schedule();
  }
  function choose(){
    const name=select.value,route=routes[name],[destLon,destLat]=places[name];
    itinerary.textContent=route.mode+' · '+route.via.join(' → ');
    const now=performance.now();
    const delta=((destLon-lon)%360+540)%360-180;
    focus={lon,lat,dx:delta,dy:destLat-lat,start:now};
    if(motion.matches){lon=destLon;lat=destLat;focus=null}
    holdUntil=now+2700;schedule();
  }
  function setPaused(value){
    paused=value;button.textContent=paused?'Reanudar animación':'Pausar animación';previous=0;schedule();
  }
  function pan(dx,dy){
    focus=null;lon=(lon+dx)%360;lat=Math.max(-80,Math.min(80,lat+dy));
    holdUntil=performance.now()+1400;schedule();
  }
  canvas.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY};focus=null;canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(drag?.id!==e.pointerId)return;
    const scale=130/canvas.clientWidth;
    pan((drag.x-e.clientX)*scale,(e.clientY-drag.y)*scale);
    drag.x=e.clientX;drag.y=e.clientY;
  });
  canvas.addEventListener('lostpointercapture',()=>{drag=null;holdUntil=performance.now()+1400});
  canvas.addEventListener('keydown',e=>{
    const step={ArrowLeft:[-12,0],ArrowRight:[12,0],ArrowUp:[0,8],ArrowDown:[0,-8]}[e.key];
    if(step){e.preventDefault();pan(...step)}
  });
  button.hidden=false;setPaused(paused);choose();
  select.addEventListener('change',choose);
  button.addEventListener('click',()=>setPaused(!paused));
  motion.addEventListener('change',()=>{focus=null;setPaused(motion.matches)});
  new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;previous=0;
    if(visible)schedule();
    else{cancelAnimationFrame(frame);frame=0}
  }).observe(canvas);
  new ResizeObserver(schedule).observe(canvas);
}
