import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { FIVE_ORIGIN,STRATEGY_CALLBACK,STRATEGY_RETURN_COOKIE,strategyLiveEnabled,validStrategySlug } from '@/lib/strategy/live-policy';

export async function POST(request:Request){
  if(request.headers.get('origin')!==FIVE_ORIGIN||request.headers.get('sec-fetch-site')==='cross-site')
    return new NextResponse('Solicitud no permitida.',{status:403});
  const form=await request.formData().catch(()=>null);
  const slug=form?.get('marca');
  if(!validStrategySlug(slug)||!strategyLiveEnabled(slug))return new NextResponse('No disponible.',{status:404});
  const [auth,db]=await Promise.all([createClient(),createServiceClient()]);
  const fail=new URL(`/${slug}/estrategia?acceso=error`,FIVE_ORIGIN);
  if(!auth||!db)return NextResponse.redirect(fail,303);
  const j=await db.from('rr_hub_projects').select('id').eq('slug',slug).maybeSingle();
  if(j.error||!j.data)return new NextResponse('No disponible.',{status:404});
  if(form?.get('action')==='signout'){
    await auth.auth.signOut({scope:'local'});
    return NextResponse.redirect(new URL(`/${slug}/estrategia`,FIVE_ORIGIN),303);
  }
  if(form?.get('action')!=='google')return NextResponse.redirect(fail,303);
  const {data,error}=await auth.auth.signInWithOAuth({provider:'google',options:{
    redirectTo:FIVE_ORIGIN+STRATEGY_CALLBACK,
  }});
  const res=NextResponse.redirect(!error&&data.url?data.url:fail,303);
  if(!error&&data.url)res.cookies.set(STRATEGY_RETURN_COOKIE,slug,{
    httpOnly:true,secure:true,sameSite:'lax',path:STRATEGY_CALLBACK,maxAge:600,
  });
  return res;
}
