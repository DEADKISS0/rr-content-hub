import { PUEDE_EDITAR, ROLE_KEYS, type RoleKey } from './flow';

/** The proof is supplied by the server from a verified identity, never form data. */
export type StaffAccess = { active:boolean; internal:boolean; verified:boolean };
export function rrBrandAccess(profile:StaffAccess|null, assignedRole?:string|null) {
  const explicit=ROLE_KEYS.includes(assignedRole as RoleKey)?assignedRole as RoleKey:null;
  if(!profile?.active)return {role:null, canSwitch:false, canEdit:false, inherited:false};
  const inherited=profile.internal&&profile.verified&&(!explicit||!PUEDE_EDITAR.includes(explicit));
  const role=inherited?'editor':explicit;
  return {role, canSwitch:!!role&&profile.internal,canEdit:!!role&&PUEDE_EDITAR.includes(role),inherited};
}
