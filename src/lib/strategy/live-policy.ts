import { PUEDE_EDITAR, type RoleKey } from '@/lib/flow';

type Identity={id:string;email?:string;email_confirmed_at?:string|null};
type Profile={id:string;email:string|null;is_active:boolean;is_team_member:boolean};
export const STRATEGY_RETURN_COOKIE='five_strategy_return';
export const FIVE_ORIGIN='https://rr-content-hub-five.vercel.app';
export const STRATEGY_CALLBACK='/acceso-rr/confirmar';
export function validStrategySlug(slug:unknown):slug is string {
  return typeof slug==='string'&&/^[a-z0-9](?:[a-z0-9-]{0,68}[a-z0-9])?$/.test(slug)&&!/(?:^|-)qa(?:-|$)/.test(slug);
}
export function strategyLiveEnabled(slug:unknown,env:Record<string,string|undefined>=process.env){
  return env.VERCEL_ENV==='production'&&env.HUB_STRATEGY_ENABLED==='1'&&validStrategySlug(slug)&&
    (env.HUB_STRATEGY_SCOPE==='all'||slug===env.HUB_STRATEGY_PILOT_SLUG);
}
export function strategyMembership(user:Identity|null,profile:Profile|null,role:string|null){
  if(!user?.email||!user.email_confirmed_at||!profile?.is_active||
     user.id!==profile.id||!profile.email||user.email.trim().toLowerCase()!==profile.email.trim().toLowerCase())return null;
  // Company-wide RR rights exist only within the Strategy feature, after Google verification.
  if(profile.is_team_member===true)return {email:profile.email,canEdit:true,team:true};
  const clientCanEdit=role==='client_approver'||PUEDE_EDITAR.includes(role as RoleKey);
  if(clientCanEdit||role==='client_viewer')return {email:profile.email,canEdit:clientCanEdit,team:false};
  return null;
}
