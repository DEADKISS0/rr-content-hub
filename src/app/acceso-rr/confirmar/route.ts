import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { verifiedRR } from '@/lib/verified-rr';
import { strategyQaRequested } from '@/lib/strategy/qa-environment';

export async function GET(request:Request){
  const requestUrl=new URL(request.url);
  const failed=new URL('/acceso-rr?error=verificacion',requestUrl.origin);
  if(strategyQaRequested())return NextResponse.redirect(failed);
  const session=await createClient();
  const code=requestUrl.searchParams.get('code');
  const token=requestUrl.searchParams.get('token_hash');
  if(!session||(!code&&!token))return NextResponse.redirect(failed);
  const result=code?await session.auth.exchangeCodeForSession(code):await session.auth.verifyOtp({token_hash:token!,type:'email'});
  if(result.error||!(await verifiedRR())){
    if(result.data.user)await session.auth.signOut({scope:'local'});
    return NextResponse.redirect(failed);
  }
  return NextResponse.redirect(new URL('/',requestUrl.origin));
}
