import 'server-only';
import { cache } from 'react';
import { cookies } from 'next/headers';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';

export const verifiedRR=cache(async()=>{
  const jar=await cookies();
  // No external call for visitors without a Supabase session.
  if(!jar.getAll().some(x=>/^sb-[a-z0-9]+-auth-token(?:\.\d+)?$/i.test(x.name)))return null;
  const [auth,db]=await Promise.all([createClient(),createServiceClient()]);
  if(!auth||!db)return null;
  const {data:{user},error}=await auth.auth.getUser();
  if(error||!user?.email||!user.email_confirmed_at)return null;
  const {data:profile,error:dbError}=await db.from('rr_hub_profiles')
    .select('id,email,full_name,is_active,is_team_member').eq('id',user.id).maybeSingle();
  if(dbError||!profile?.is_active||!profile.is_team_member||profile.email?.toLowerCase()!==user.email.toLowerCase())return null;
  return {id:user.id,email:profile.email as string,name:(profile.full_name??profile.email) as string};
});
