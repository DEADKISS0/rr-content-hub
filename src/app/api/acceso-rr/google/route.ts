import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { strategyQaRequested } from '@/lib/strategy/qa-environment';

export async function GET(request:Request){
  const failure=new URL('/acceso-rr?error=verificacion',request.url);
  if(strategyQaRequested()||process.env.VERCEL_ENV!=='production'||request.headers.get('sec-fetch-site')==='cross-site')
    return NextResponse.redirect(failure);
  const auth=await createClient();
  if(!auth)return NextResponse.redirect(failure);
  const {data,error}=await auth.auth.signInWithOAuth({provider:'google',options:{
    redirectTo:'https://rr-content-hub-five.vercel.app/acceso-rr/confirmar',
  }});
  return NextResponse.redirect(!error&&data.url?data.url:failure);
}
