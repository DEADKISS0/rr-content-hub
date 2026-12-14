/**
 * GET /api/workspace/equipo?proyecto=wundeer — quién puede votar en este cliente.
 *
 * MEDIDO 2026-10-03. El selector de perfil solo vivía en la ficha de una pieza y en
 * la pantalla de votación, y en la barra había un ENLACE que llevava a la pantalla
 * de votación. MEDIDO en producción: en el tablero no había forma de cambiar de
 * perfil sin salirse de donde estás. «No deja cambiar el perfil» era eso: desde el
 * tablero no había con qué.
 *
 * Se lee aquí, y no se pasa por props, por una razón práctica: `WorkspaceShell` lo
 * usan ocho pantallas y cada una tendría que pedir el equipo. Un fetch en el propio
 * selector lo resuelve una vez, y la barra y la ficha muestran la misma lista sin
 * que una dependa de la otra.
 *
 * Es una lectura del equipo que ya puede votar —nombres y correos de gente que está
 * en `rr_hub_profiles` con `is_team_member` e `is_active`— que la pantalla de
 * votación ya muestra. No añade acceso a nada que no estuviera a la vista.
 *
 * DESDE 2026-10-04 responde también SIN sesión, y solo con esa lista de equipo
 * (`clientes: []`): el selector necesita la lista para que alguien elija su
 * perfil, y elegir su perfil es lo que crea la cookie. Los clientes del proyecto
 * siguen exigiendo sesión. Ver el comentario del handler.
 */
import { NextResponse } from 'next/server';

import { createServiceClient } from '@/lib/supabase/service';
import { quienEs } from '@/lib/quien-es';
import { DEMO_MODE } from '@/lib/demo-mode';

export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  if (DEMO_MODE) {
    return NextResponse.json(
      { equipo: [], clientes: [], demo: true },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  }

  // Sin sesión se sigue respondiendo, pero SOLO con la lista del equipo interno.
  //
  // MEDIDO 2026-10-04 (L6): aquí había un 401, y era el huevo y la gallina del
  // selector. El desplegable pide esta lista para que alguien elija su perfil, y
  // elegir su perfil es lo que crea la cookie (`/api/perfil-sesion`). Con el 401,
  // un navegador limpio decía «SIN EQUIPO DE VOTACIÓN CONFIGURADO» y no había
  // forma de elegir a nadie: la ruta que da la lista pedía justo lo que la lista
  // sirve para conseguir.
  //
  // Lo que se abre es lo mínimo: los nombres y correos del EQUIPO —personas de
  // RR con `is_team_member` e `is_active`—, que es la misma lista que la pantalla
  // de votación ya muestra en el desplegable. Los CLIENTES no: un cliente de este
  // proyecto es un dato de un tercero, y sin sesión no hay contra quién comprobar
  // acceso. Por eso sin sesión la respuesta lleva `clientes: []` y no se lee
  // `rr_hub_access` en absoluto.
  const sesion = await quienEs();

  const proyecto = new URL(request.url).searchParams.get('proyecto');
  if (!proyecto) {
    return NextResponse.json({ error: 'Falta el proyecto.' }, { status: 400 });
  }

  const supabase = await createServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: 'El servidor no tiene Supabase.' }, { status: 500 });
  }

  const { data: fila, error: proyectoError } = await supabase
    .from('rr_hub_projects')
    .select('id')
    .eq('slug', proyecto)
    .maybeSingle();
  if (proyectoError) {
    return NextResponse.json({ error: proyectoError.message }, { status: 500 });
  }
  if (!fila) {
    return NextResponse.json({ error: 'Ese cliente no existe.' }, { status: 404 });
  }

  // MEDIDO 2026-10-04: el filtro era `is_team_member = true` y por eso salían
  // 18 nombres, uno de ellos la cuenta de servicio `rraliadosteam@gmail.com`
  // («RR Aliados»). Nadie vota con esa cuenta: no es una persona. Se marcó
  // `is_team_member = false` en la base y el filtro la deja fuera sola, sin
  // tener que escribir su correo en el código.
  //
  // Ahora entra también QUIEN ES CLIENTE, que son perfiles reales con
  // `is_team_member = false` pero que tienen `client_viewer` en
  // `rr_hub_access` para este cliente. La pregunta que hace este endpoint es
  // «¿quién puede votar aquí?», no «¿quién es del equipo?». Un cliente que
  // puede ver el tablero puede opinar sobre lo que se le muestra.
  //
  // Lo que NO entra: los perfiles que no tienen fila en `rr_hub_access` para este
  // proyecto. Un nombre sin acceso es un botón que al tocarlo da error.
  //
  // Con sesión, como siempre. Sin sesión no se lee: sin identidad no hay acceso
  // que comprobar, y la lista de clientes sale vacía sin consultar la tabla.
  const conAccesoIds = new Set<string>();
  if (sesion) {
    const { data: conAcceso } = await supabase
      .from('rr_hub_access')
      .select('user_id')
      .eq('project_id', fila.id);
    for (const acceso of conAcceso ?? []) {
      if (acceso?.user_id) conAccesoIds.add(acceso.user_id as string);
    }
  }

  const { data, error } = await supabase
    .from('rr_hub_profiles')
    .select('id, email, full_name, is_team_member')
    .eq('is_active', true)
    .order('full_name');
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // El equipo primero y los clientes despues, para que el equipo —que es quien
  // mas usa esto— quede arriba y el cliente reconoce el suyo sin buscarlo.
  const equipo = (data ?? [])
    .filter((p: { is_team_member: boolean }) => p.is_team_member === true)
    .map((p: { email?: string; full_name?: string }) => ({
      email: String(p.email ?? '').trim(),
      nombre: String(p.full_name ?? '').trim() || String(p.email ?? '').trim(),
    }))
    // Un perfil sin correo no se puede comprobar contra la base al votar: si se
    // ofreciera, el servidor lo rechazaria y el elector no entenderia por que.
    .filter((p: { email: string }) => p.email.length > 0);

  const clientes = (data ?? [])
    .filter((p: { id: string; is_team_member: boolean }) => p.is_team_member !== true)
    .filter((p: { id: string }) => conAccesoIds.has(p.id))
    .map((p: { email?: string; full_name?: string }) => ({
      email: String(p.email ?? '').trim(),
      nombre: String(p.full_name ?? '').trim() || String(p.email ?? '').trim(),
    }))
    .filter((p: { email: string }) => p.email.length > 0);

  return NextResponse.json(
    { equipo, clientes },
    { headers: { 'Cache-Control': 'private, max-age=60' } },
  );
}