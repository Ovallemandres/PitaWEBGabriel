// Public Supabase project settings shared by the estimator and the tariff editor.
export const endpoint='https://bpfjzvmtbwdlwtoqmutx.supabase.co';
export const publicKey='sb_publishable_yHC0DOg3l5tYRgTrYGL3Eg_yvKjksQS';
export const defaultRates=Object.freeze({under3:710,under5:690,under10:670,from10:650});
export const tierLabels={under3:'Menos de 3 m³',under5:'Desde 3 hasta menos de 5 m³',under10:'Desde 5 hasta menos de 10 m³',from10:'Desde 10 m³'};
export const money=n=>new Intl.NumberFormat('es-VE',{style:'currency',currency:'USD',currencyDisplay:'code'}).format(n);
export const number=(n,digits=3)=>new Intl.NumberFormat('es-VE',{maximumFractionDigits:digits}).format(n);
export function validRates(row){
  return row && Object.keys(defaultRates).every(k=>Number.isFinite(row[k])&&row[k]>0);
}
export async function request(path,{token=publicKey,method='GET',body,headers={}}={}){
  const opts={method,cache:'no-store',signal:AbortSignal.timeout(7000),headers:{apikey:publicKey,...headers}};
  if(token!==publicKey)opts.headers.Authorization='Bearer '+token;
  if(body){opts.headers['Content-Type']='application/json';opts.body=JSON.stringify(body)}
  const response=await fetch(endpoint+path,opts);
  if(!response.ok)throw Error('La solicitud no se completó ('+response.status+').');
  const raw=await response.text();
  return raw?JSON.parse(raw):null;
}
export async function loadRates(){
  const rows=await request('/rest/v1/plexus_tariffs?id=eq.1&select=under3,under5,under10,from10,version');
  if(!validRates(rows?.[0]))throw Error('Tarifario pendiente.');
  return rows[0];
}
export function estimate({length,width,height,weight},rates){
  if(![length,width,height,weight].every(x=>Number.isFinite(x)&&x>0))throw Error('Escribe una medida y un peso mayores que cero.');
  const volume=length*width*height/1e6;
  const billed=Math.max(.0077,volume);
  const density=weight/volume;
  const rate=rates[billed<3?'under3':billed<5?'under5':billed<10?'under10':'from10'];
  const special=density>400;
  const total=special?null:billed*rate;
  if(!Number.isFinite(density)||!Number.isFinite(billed*rate))throw Error('Revisa las medidas y el peso.');
  return {volume,billed,density,rate,special,total};
}
