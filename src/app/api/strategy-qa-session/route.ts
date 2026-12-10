import { NextResponse } from 'next/server';
import { crearSesion, NOMBRE_COOKIE } from '@/lib/hub-session';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { createServiceClient } from '@/lib/supabase/service';

const fixtures = {
  cliente: 'qa-estrategia-cliente@example.invalid',
  rr: 'qa-estrategia-rr@example.invalid',
};
export async function POST(request:Request) {
  const qa=strategyQaEnvironment();
  if(!qa||request.headers.get('sec-fetch-site')==='cross-site')return new NextResponse(null,{status:404});
  const body = await request.json().catch(()=>null);
  const role: unknown = body?.profile;
  if(role!=='cliente'&&role!=='rr')return new NextResponse(null,{status:400});
  const service=await createServiceClient();
  const result=await service?.from('rr_hub_profiles').select('email,full_name,is_active').eq('email',fixtures[role]).maybeSingle();
  if(result?.error||!result?.data?.is_active)return new NextResponse(null,{status:503});
  const {valor,maxAge}=crearSesion({email:result.data.email,nombre:result.data.full_name,proyecto:qa.slug});
  const reply=NextResponse.json({ok:true},{headers:{'Cache-Control':'private, no-store'}});
  reply.cookies.set(NOMBRE_COOKIE,valor,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge});
  return reply;
}
