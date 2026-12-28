import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';
import { catalogoIncluye } from '@/lib/config';
import { createServiceClient } from '@/lib/supabase/service';
import { validarPilar } from '@/lib/pilares-estrategia';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/estrategia — el alta de un pilar de estrategia.
 *
 * POR QUE UNA RUTA Y NO UN COMPONENTE ESCRIBIENDO
 *
 * `npm run verify:writes` prohíbe que un módulo de `components/` o `lib/`
 * escriba en una tabla `rr_hub_*`: el navegador no tiene la clave del servidor y
 * la escritura con la clave anónima devolvía cero filas en silencio. El alta de
 * pilares no es una excepción.
 *
 * POR QUE CON GUARD DE ADMIN
 *
 * Un pilar es una afirmación sobre la estrategia de un cliente. Escribirla no es
 * lo mismo que votar una pieza: la decide Dirección. `requireAdmin` es la misma
 * guarda que protege `/audit/admin`, y corre ANTES de tocar la base.
 *
 * LOS CODIGOS NO SE ESCONDEN (a diferencia de la página, que da 404)
 *
 * La página devuelve 404 a quien no es admin para no confirmar que existe. Una
 * API tiene que decir qué pasó, o quien llena el formulario no puede corregir
 * nada: 401 sin sesión, 403 con sesión y sin rol, 400 con el cuerpo inválido o un
 * pilar repetido, 404 si el cliente no existe y 500 si la base falla. No hay 409
 * porque un nombre repetido es un dato que la persona corrige en el formulario.
 *
 * LO QUE NO HACE: no borra, no edita y no genera nada. Solo hay POST.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const admin = await requireAdmin();
  if (!admin.allowed) {
    if (admin.reason === 'no-session') {
      return NextResponse.json({ error: 'No has entrado.' }, { status: 401 });
    }
    if (admin.reason === 'auth-disabled') {
      // Sin cliente de Supabase no se puede comprobar el rol: es un fallo del
      // servidor, no un rechazo de esta persona.
      return NextResponse.json({ error: 'El servidor no tiene Supabase.' }, { status: 500 });
    }
    return NextResponse.json({ error: 'No eres administrador.' }, { status: 403 });
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: 'El cuerpo no es JSON.' }, { status: 400 });
  }
  const datos = (cuerpo ?? {}) as Record<string, unknown>;

  const proyecto = typeof datos.proyecto === 'string' ? datos.proyecto.trim() : '';
  if (!proyecto) {
    return NextResponse.json({ error: 'Falta el cliente.' }, { status: 400 });
  }

  const validado = validarPilar(datos);
  if (!validado.ok) {
    return NextResponse.json({ error: validado.error }, { status: 400 });
  }

  const supabase = await createServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: 'El servidor no tiene Supabase.' }, { status: 500 });
  }

  // El `project_id` sale de esta consulta y nunca del cuerpo: aceptar el del
  // cliente dejaría escribir pilares en un proyecto que quien escribe no abrió.
  const { data: fila, error: errorProyecto } = await supabase
    .from('rr_hub_projects')
    .select('id, slug')
    .eq('slug', proyecto)
    .maybeSingle();
  if (errorProyecto) {
    return NextResponse.json({ error: errorProyecto.message }, { status: 500 });
  }
  if (!fila) {
    return NextResponse.json({ error: 'Ese cliente no existe.' }, { status: 404 });
  }
  // El catálogo activo también cierra el alta de estrategia: un cliente fuera
  // de los tres activos no es un destino válido de escritura.
  if (typeof fila.slug === 'string' && !catalogoIncluye(fila.slug)) {
    return NextResponse.json({ error: 'Ese cliente no existe.' }, { status: 404 });
  }

  const { data, error } = await supabase
    .from('rr_hub_strategy_pillars')
    .insert({ project_id: fila.id, ...validado.pilar })
    .select('id, project_id, pilar, audiencia, funnel_stage, cadence, target_count, notas, created_at, updated_at')
    .maybeSingle();

  if (error) {
    // 23505 es el índice único (project_id, pilar): no es un fallo del servidor,
    // es un pilar que ya existe y que la persona puede nombrar de otra forma.
    if (error.code === '23505') {
      return NextResponse.json({ error: 'Ese cliente ya tiene un pilar con ese nombre.' }, { status: 400 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  if (!data) {
    // Sin fila devuelta no se puede afirmar que se guardó.
    return NextResponse.json({ error: 'La base no devolvió el pilar guardado.' }, { status: 500 });
  }

  return NextResponse.json({ pilar: data }, { status: 201 });
}
