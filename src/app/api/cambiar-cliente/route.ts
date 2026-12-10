import { NextResponse, type NextRequest } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { crearSesion, NOMBRE_COOKIE } from '@/lib/hub-session';
import { quienEs } from '@/lib/quien-es';
import { clienteExiste } from '@/lib/projects';
import { catalogoIncluye } from '@/lib/config';

import { rrBrandAccess } from '@/lib/rr-brand-access';

export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  if(request.headers.get('sec-fetch-site')==='cross-site')return NextResponse.json({error:'No se pudo cambiar de cliente.'},{status:403});
  const sesion=await quienEs();
  if (!sesion) {
    return NextResponse.json({ success: true, proyecto: null, rol: null });
  }
  const body=(await request.json().catch(()=>null)) as {proyecto?:string}|null;
  const destino=String(body?.proyecto??'').trim().toLowerCase();
  if(!destino||(!sesion?.rrVerified&&!catalogoIncluye(destino))||!(await clienteExiste(destino)))
    return NextResponse.json({error:'Ese cliente no existe.'},{status:404});
  if(destino===sesion.proyecto)return NextResponse.json({success:true,proyecto:destino,rol:null});
  const db=await createServiceClient();
  if(!db)return NextResponse.json({error:'No se pudo comprobar el acceso.'},{status:503});
  const [person,project]=await Promise.all([
    db.from('rr_hub_profiles').select('id,full_name,is_active,is_team_member').ilike('email',sesion.email).maybeSingle(),
    db.from('rr_hub_projects').select('id').eq('slug',destino).maybeSingle(),
  ]);
  if(person.error||project.error)return NextResponse.json({error:'No se pudo comprobar el acceso.'},{status:503});
  if(!person.data||!project.data)return NextResponse.json({error:'No tienes acceso a esta marca.'},{status:403});
  const grant=await db.from('rr_hub_access').select('role_in_project').eq('user_id',person.data.id).eq('project_id',project.data.id).maybeSingle();
  if(grant.error)return NextResponse.json({error:'No se pudo comprobar el acceso.'},{status:503});
  const choice=rrBrandAccess({active:person.data.is_active===true,internal:person.data.is_team_member===true,verified:sesion.rrVerified===true},grant.data?.role_in_project);
  if(!choice.canSwitch)return NextResponse.json({error:person.data.is_team_member?'Verifica tu cuenta RR para abrir esta marca.':'No tienes acceso a esta marca.'},{status:403});
  const nombre=person.data.full_name||sesion.nombre;
  const res=NextResponse.json({success:true,proyecto:destino,rol:choice.role,desde:sesion.proyecto,nombre});
  const cookie=crearSesion({email:sesion.email,nombre,proyecto:destino});
  res.cookies.set(NOMBRE_COOKIE,cookie.valor,{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',maxAge:cookie.maxAge});
  return res;
}
