import {estimate,loadRates,money,request,tierLabels} from '../tariffs.js';

const access=document.querySelector('#access'), editor=document.querySelector('#editor'), prices=document.querySelector('#prices');
const status=document.querySelector('#status');
let token=null,version=null,expiry, busy=false;
for(const [key,title] of Object.entries(tierLabels)){
  const label=document.createElement('label'),input=document.createElement('input');
  label.textContent=title;input.name=key;input.type='number';input.min='0.01';input.max='9999999.99';input.step='0.01';input.required=true;
  label.append(input);prices.append(label);
}
const preview=document.createElement('output');
preview.setAttribute('aria-live','polite');
const publish=document.createElement('button');
publish.textContent='Publicar tarifas';publish.className='button orange';
prices.append(preview,publish);
function values(){return Object.fromEntries(Object.keys(tierLabels).map(k=>[k,prices.elements[k].valueAsNumber]))}
function example(){
  const result=estimate({length:100,width:100,height:100,weight:10},values());
  preview.textContent='Ejemplo · Flete de 1 m³: '+money(result.total);
}
prices.oninput=()=>{if(prices.checkValidity())example();else preview.textContent=''}
async function populate(){
  const row=await loadRates();version=row.version;
  for(const key of Object.keys(tierLabels))prices.elements[key].value=row[key];
  example();
}
function clearSession(message){
  clearTimeout(expiry);token=null;version=null;editor.hidden=true;access.hidden=false;access.reset();prices.reset();status.textContent=message;
}
access.onsubmit=async event=>{
  event.preventDefault();
  const button=access.querySelector('button');button.disabled=true;status.textContent='Verificando acceso…';
  try{
    const session=await request('/auth/v1/token?grant_type=password',{method:'POST',body:{email:access.elements.email.value.trim(),password:access.elements.password.value}});
    token=session.access_token;
    const admin=await request('/rest/v1/plexus_tariff_admin?select=user_id&limit=1',{token});
    if(!admin.length)throw Error('Acceso restringido.');
    await populate();access.reset();access.hidden=true;editor.hidden=false;status.textContent='';
    expiry=setTimeout(()=>clearSession('La sesión venció. Ingresa de nuevo.'),session.expires_in*1000);
  }catch{clearSession('No se pudo abrir el tarifario. Comprueba tus credenciales, el permiso de administrador y la conexión.')}
  finally{button.disabled=false}
};
prices.onsubmit=async event=>{
  event.preventDefault();if(busy||!token)return;busy=true;publish.disabled=true;status.textContent='Publicando…';
  try{
    const rows=await request('/rest/v1/plexus_tariffs?id=eq.1&version=eq.'+version+'&select=version',{token,method:'PATCH',body:values(),headers:{Prefer:'return=representation'}});
    if(!rows?.length){await populate();status.textContent='La tarifa cambió o tu permiso venció. Se cargaron los valores publicados. Revisa antes de guardar.'}
    else{version=rows[0].version;status.textContent='Tarifas publicadas. Ya están disponibles para nuevas consultas.'}
  }catch{status.textContent='No se confirmó la publicación. Revisa tu conexión y vuelve a consultar antes de reintentar.'}
  finally{busy=false;publish.disabled=false}
};
document.querySelector('#logout').onclick=()=>{
  const previous=token;clearSession('Sesión cerrada.');
  if(previous)request('/auth/v1/logout?scope=local',{method:'POST',token:previous}).catch(()=>{});
};
