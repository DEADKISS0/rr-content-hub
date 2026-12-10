import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { ipDePeticion } from '@/lib/rate-limit';
import { checkDbLimit,recordDbFailure,recordDbSuccess } from '@/app/api/_lib/rate-limit-db';
import { strategyQaRequested } from '@/lib/strategy/qa-environment';
import { z } from 'zod';

const input=z.strictObject({email:z.email().max(254),code:z.string().regex(/^\d{6}$/).optional()});
const response=(message:string,status=200)=>NextResponse.json({message},{status,headers:{'Cache-Control':'no-store'}});
const generic='Si tu correo está registrado en RR, recibirás un correo de acceso.';
export async function POST(request:Request){
  if(strategyQaRequested())return response('Los correos están desactivados en esta vista previa.',404);
  if(request.headers.get('sec-fetch-site')==='cross-site')return response('Solicitud no permitida.',403);
  const body=input.safeParse(await request.json().catch(()=>null));
  if(!body.success)return response('Revisa el correo y el código.',400);
  const email=body.data.email.trim().toLowerCase();
  const ip=ipDePeticion(request.headers),scope=body.data.code?'/api/acceso-rr:verify':'/api/acceso-rr:send';
  if(!await checkDbLimit(ip,scope,5))return response('Demasiados intentos. Espera unos minutos.',429);
  await recordDbFailure(ip,scope);
  const [auth,db]=await Promise.all([createClient(),createServiceClient()]);
  if(!auth||!db)return response('El acceso de RR no está disponible.',503);
  const {data:profile}=await db.from('rr_hub_profiles').select('id,email').eq('email',email).eq('is_active',true).eq('is_team_member',true).maybeSingle();
  if(!profile)return response(body.data.code?'Código incorrecto o vencido.':generic,body.data.code?400:200);
  if(!body.data.code){
    // This handler only runs after the person explicitly requests a sign-in email.
    const site=process.env.VERCEL_ENV==='production'?'https://rr-content-hub-five.vercel.app':null;
    await auth.auth.signInWithOtp({email,options:{shouldCreateUser:false,...(site?{emailRedirectTo:`${site}/acceso-rr/confirmar`}:{})}});
    return response(generic);
  }
  const {data,error}=await auth.auth.verifyOtp({email,token:body.data.code,type:'email'});
  if(error||!data.user||data.user.id!==profile.id||!data.user.email_confirmed_at){
    if(data.user)await auth.auth.signOut({scope:'local'});
    return response('Código incorrecto o vencido.',400);
  }
  await recordDbSuccess(ip,scope);
  return response('Cuenta verificada.');
}
