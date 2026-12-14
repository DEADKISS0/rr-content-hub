import { NextResponse } from 'next/server';
import { canvasTree } from '@/lib/strategy/canvas';
import { FIVE_ORIGIN } from '@/lib/strategy/live-policy';
import { strategyLiveAccess } from '@/lib/strategy/live-context';
type Context={params:Promise<{projectSlug:string}>};
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
const failure=(kind:string)=>json({error:'No tienes acceso a esta estrategia.'},kind==='unavailable'?503:kind==='disabled'?404:kind==='signin'?401:403);
const allowed=(request:Request)=>request.headers.get('sec-fetch-site')!=='cross-site'&&(!request.headers.get('origin')||request.headers.get('origin')===FIVE_ORIGIN);

export async function GET(request:Request,{params}:Context){
  if(!allowed(request))return failure('denied');
  const access=await strategyLiveAccess((await params).projectSlug);
  if(access.kind!=='ok')return failure(access.kind);
  const rsp=await access.db.rpc('rr_hub_read_strategy_phase_two',{p_project_id:access.id,p_email:access.email});
  if(rsp.error||!rsp.data||typeof rsp.data!=='object')return json({error:'No pude cargar la estrategia.'},503);
  // Defense in depth: internal tests are never serialized to the client profile.
  const safe={...rsp.data};
  if(!access.team)delete safe.tests;
  const result=canvasTree.safeParse(safe);
  return result.success?json({...result.data,canEdit:access.canEdit}):json({error:'No pude cargar la estrategia.'},503);
}

export async function PUT(request:Request,{params}:Context){
  if(!allowed(request))return failure('denied');
  if(!request.headers.get('content-type')?.startsWith('application/json'))return json({error:'Formato no válido.'},415);
  if(Number(request.headers.get('content-length'))>450000)return json({error:'El borrador pesa demasiado.'},413);
  const access=await strategyLiveAccess((await params).projectSlug);
  if(access.kind!=='ok')return failure(access.kind);
  if(!access.canEdit)return failure('denied');
  const raw=await request.text().catch(()=>'');
  if(raw.length>450000)return json({error:'El borrador pesa demasiado.'},413);
  let body:unknown;
  try{body=JSON.parse(raw);}catch{return json({error:'No pude leer el borrador.'},400);}
  const draft=canvasTree.safeParse(body);
  if(!draft.success)return json({error:draft.error.issues[0]?.message??'Revisa el borrador.'},400);
  if(!access.team&&draft.data.tests!==undefined)return failure('denied');
  const {data,error}=await access.db.rpc('rr_hub_save_strategy_phase_two',{
    p_project_id:access.id,p_email:access.email,p_expected:draft.data.revision,p_tree:draft.data,
  });
  if(error)return json({error:'No pude guardar. Tus cambios siguen en pantalla.'},503);
  if(data?.status==='protected')return json({error:'Para quitar esta rama, pídeselo al equipo de RR.'},403);
  if(data?.status==='conflict')return json({error:'Alguien guardó otra versión. Copia tus cambios antes de recargar.'},409);
  if(data?.status!=='saved'||!Number.isInteger(data.revision))return failure('denied');
  return json({revision:data.revision});
}
