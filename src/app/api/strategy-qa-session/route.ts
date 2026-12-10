import { NextResponse } from 'next/server';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { QA_PROFILES, isQaProfileForBrand, signStrategyQaSession } from '@/lib/strategy/qa-session';
import { QA_PRIMARY_BRAND } from '@/lib/strategy/qa-brands';
import { createServiceClient } from '@/lib/supabase/service';

export async function POST(request:Request) {
  if(!strategyQaEnvironment()||request.headers.get('sec-fetch-site')==='cross-site')return new NextResponse(null,{status:404});
  if(!request.headers.get('content-type')?.startsWith('application/json')) return new NextResponse(null,{status:415});
  const body = await request.json().catch(()=>null);
  const role: unknown = body?.profile;
  if(role!=='cliente'&&role!=='rr')return new NextResponse(null,{status:400});
  const slug:unknown=body?.slug??QA_PRIMARY_BRAND;
  if(typeof slug!=='string'||!isQaProfileForBrand(role,slug))return new NextResponse(null,{status:403});
  const service=await createServiceClient();
  const result=await service?.from('rr_hub_profiles').select('full_name,is_active').eq('email',QA_PROFILES[role]).maybeSingle();
  if(result?.error||!result?.data?.is_active)return new NextResponse(null,{status:503});
  const token=signStrategyQaSession(role,result.data.full_name,slug);
  return token?NextResponse.json({token},{headers:{'Cache-Control':'private, no-store'}}):new NextResponse(null,{status:404});
}
