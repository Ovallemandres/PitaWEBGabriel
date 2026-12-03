const textureURL = 'assets/box-color.webp';
const vertexSource = `
attribute vec3 position, normal;
attribute vec2 uv;
uniform vec3 angle;
uniform vec2 origin, scale;
varying vec2 tex;
varying float light;
vec3 rotate(vec3 p) {
  vec3 c = cos(angle), s = sin(angle);
  p = vec3(c.y*p.x+s.y*p.z, p.y, -s.y*p.x+c.y*p.z);
  p = vec3(p.x, c.x*p.y-s.x*p.z, s.x*p.y+c.x*p.z);
  return vec3(c.z*p.x-s.z*p.y, s.z*p.x+c.z*p.y, p.z);
}
void main() {
  vec3 p=rotate(position);
  gl_Position=vec4(origin+p.xy*scale/(1.0-p.z*0.09), -0.3*p.z, 1.0);
  light=0.79+0.22*max(0.0,dot(rotate(normal),normalize(vec3(-0.35,0.8,1.0))));
  tex=uv;
}`;
const fragmentSource = `
precision mediump float;
varying vec2 tex;
varying float light;
uniform sampler2D cardboard;
void main(){gl_FragColor=vec4(texture2D(cardboard,tex).rgb*light,1.0);}`;

export async function mountParcel(){
  const canvas=document.querySelector('#box');
  const view=document.querySelector('#parcel-view');
  const calculator=document.querySelector('#calculadora');
  const landing=document.querySelector('#parcel-landing');
  const stage=canvas.parentElement;
  const btn=document.querySelector('#rotate');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const gl=canvas.getContext('webgl',{alpha:true,antialias:true});
  if(!gl) return;
  const program=gl.createProgram();
  for(const [type,source] of [[gl.VERTEX_SHADER,vertexSource],[gl.FRAGMENT_SHADER,fragmentSource]]){
    const shader=gl.createShader(type);
    gl.shaderSource(shader,source);
    gl.compileShader(shader);
    if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error('No se pudo preparar el modelo.');
    gl.attachShader(program,shader);
  }
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const img=new Image();
  img.src=textureURL;
  const [data]=await Promise.all([fetch('assets/box-mesh.json').then(r=>r.json()),img.decode()]);
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW);
  for(const [name,size,offset] of [['position',3,0],['normal',3,12],['uv',2,24]]){
    const loc=gl.getAttribLocation(program,name);
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc,size,gl.FLOAT,false,32,offset);
  }
  gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  gl.enable(gl.DEPTH_TEST);
  const uniform=name=>gl.getUniformLocation(program,name);
  const angle=uniform('angle'), origin=uniform('origin'), scale=uniform('scale');
  let start=performance.now(), manual=0, frame=0, dragging=null;
  let displayedProgress, previousFrame;
  const duration=1500;
  const scrollTurn=2*Math.PI+.7;
  function draw(now){
    frame=0;
    const width=canvas.clientWidth,height=canvas.clientHeight;
    const px=Math.min(devicePixelRatio||1,1.65);
    if(canvas.width!==Math.round(width*px)||canvas.height!==Math.round(height*px)){
      canvas.width=Math.round(width*px);canvas.height=Math.round(height*px);
      gl.viewport(0,0,canvas.width,canvas.height);
    }
    const rect=view.getBoundingClientRect();
    const end=landing.getBoundingClientRect();
    const target=calculator.offsetTop;
    const progress=Math.max(0,Math.min(1,scrollY/target));
    // Soften discrete wheel/snap steps while tracking the user's actual position.
    const elapsed=Math.min(48,Math.max(0,now-(previousFrame??now-16)));
    previousFrame=now;
    if(displayedProgress===undefined||reduced.matches)displayedProgress=progress;
    displayedProgress+=(progress-displayedProgress)*(-Math.expm1(-elapsed/95));
    if(Math.abs(progress-displayedProgress)<.0005)displayedProgress=progress;
    const t=reduced.matches?Number(progress>=.5):displayedProgress*displayedProgress*(3-2*displayedProgress);
    const x=(rect.left+rect.width/2)*(1-t)+(end.left+end.width/2)*t;
    const canvasTop=canvas.getBoundingClientRect().top;
    const landingY=end.top-Math.max(0,target-scrollY)-canvasTop+end.height/2;
    const y=(rect.top+scrollY+rect.height/2)*(1-t)+landingY*t;
    const heroRadius=Math.min(rect.width*.37,rect.height*.41);
    const landingRadius=Math.min(heroRadius*1.3,end.width*.46,end.height*.49);
    const radius=heroRadius*(1-t)+landingRadius*t;
    const entry=reduced.matches?1:Math.min(1,Math.max(0,(now-start)/duration));
    const spin=-Math.pow(1-entry,3)*(Math.PI*2+.46);
    gl.uniform3f(angle,-.26+.18*t,Math.PI+.46+spin+manual*(1-t)-t*scrollTurn,-.09+.19*t);
    gl.uniform2f(origin,x/width*2-1,1-y/height*2);
    gl.uniform2f(scale,2*radius/width,2*radius/height);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES,0,data.length/8);
    if(entry<1||displayedProgress!==progress) schedule();
  }
  function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
  btn.hidden=false;
  btn.addEventListener('click',()=>{if(reduced.matches)manual+=Math.PI/4;else start=performance.now();schedule()});
  view.addEventListener('pointerdown',e=>{if(e.target.closest('button'))return;dragging=e.clientX;view.setPointerCapture(e.pointerId)});
  view.addEventListener('pointermove',e=>{if(dragging===null)return;manual+=(e.clientX-dragging)*.013;dragging=e.clientX;schedule()});
  view.addEventListener('lostpointercapture',()=>{dragging=null});
  addEventListener('scroll',schedule,{passive:true});
  const layoutObserver=new ResizeObserver(schedule);
  layoutObserver.observe(view);
  layoutObserver.observe(calculator);
  reduced.addEventListener('change',schedule);
  canvas.addEventListener('webglcontextlost',()=>{stage.classList.remove('ready');btn.hidden=true});
  if(document.readyState!=='complete')await new Promise(resolve=>addEventListener('load',resolve,{once:true}));
  start=performance.now();
  stage.classList.add('ready');
  schedule();
}
