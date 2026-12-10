import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { FIVE_ORIGIN,STRATEGY_CALLBACK,STRATEGY_RETURN_COOKIE,strategyLiveEnabled,validStrategySlug } from '@/lib/strategy/live-policy';

export async function GET(request:NextRequest){
  const slug=request.cookies.get(STRATEGY_RETURN_COOKIE)?.value;
  if(!validStrategySlug(slug)||!strategyLiveEnabled(slug))return NextResponse.redirect(FIVE_ORIGIN);
  const url=new URL(request.url);
  const dest=new URL(`/${slug}/estrategia`,FIVE_ORIGIN);
  const auth=await createClient(),code=url.searchParams.get('code');
  if(!auth||!code)dest.searchParams.set('acceso','error');
  else {
    const {error}=await auth.auth.exchangeCodeForSession(code);
    if(error)dest.searchParams.set('acceso','error');
  }
  // Only Strategy uses this verified Supabase identity; its API checks membership again.
  const res=NextResponse.redirect(dest);
  res.cookies.set(STRATEGY_RETURN_COOKIE,'',{path:STRATEGY_CALLBACK,maxAge:0,httpOnly:true,secure:true,sameSite:'lax'});
  return res;
}
