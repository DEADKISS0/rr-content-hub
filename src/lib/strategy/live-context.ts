import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { strategyLiveEnabled,strategyMembership } from './live-policy';

export async function strategyLiveAccess(slug:string){
  if(!strategyLiveEnabled(slug))return {kind:'disabled'} as const;
  const auth=await createClient();
  if(!auth)return {kind:'unavailable'} as const;
  const {data:{user},error}=await auth.auth.getUser();
  if(error||!user?.email_confirmed_at)return {kind:'signin'} as const;
  const db=await createServiceClient();
  if(!db)return {kind:'unavailable'} as const;
  const [p,j]=await Promise.all([
    db.from('rr_hub_profiles').select('id,email,is_active,is_team_member').eq('id',user.id).maybeSingle(),
    db.from('rr_hub_projects').select('id,name').eq('slug',slug).maybeSingle(),
  ]);
  if(p.error||j.error)return {kind:'unavailable'} as const;
  if(!p.data||!j.data)return {kind:'denied'} as const;
  const a=await db.from('rr_hub_access').select('role_in_project').eq('user_id',user.id).eq('project_id',j.data.id).maybeSingle();
  if(a.error)return {kind:'unavailable'} as const;
  const role=strategyMembership(user,p.data,a.data?.role_in_project??null);
  return role?{kind:'ok',id:j.data.id,brandName:j.data.name,actorId:user.id,db,...role} as const:{kind:'denied'} as const;
}

export async function strategyAuthorizedBrands(access:Extract<Awaited<ReturnType<typeof strategyLiveAccess>>,{kind:'ok'}>){
  const [all,grants]=await Promise.all([
    access.db.from('rr_hub_projects').select('id,slug,name').order('name'),
    access.team?null:access.db.from('rr_hub_access').select('project_id').eq('user_id',access.actorId),
  ]);
  if(all.error||grants?.error)return [];
  const scope=access.team?null:new Set(grants?.data?.map(row=>row.project_id));
  return (all.data??[]).filter(b=>(!scope||scope.has(b.id))&&strategyLiveEnabled(b.slug));
}
