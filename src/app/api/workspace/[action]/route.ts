import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { NextRequest, NextResponse } from 'next/server';

import { allowedTransitions, ganoLaVotacion, perdioLaVotacion, estadoVotacion, VOTOS_NECESARIOS, votosParaDecidir, ROLE_LABEL, salidaDeLaVotacion, caidaDeLaVotacion, hayCambioPedido, frenaLaVotacion, salidaDelCambioPedido, DECISIONES_VOTO, type DecisionVoto, type RoleKey, type WorkflowStatus, PUEDE_EDITAR, PUEDE_ESCRIBIR_GUION, PUEDE_COMENTAR, PUEDE_BORRAR, PUEDE_BORRAR_ESTADOS } from '@/lib/flow';
import { rolEnProyecto } from '@/lib/project-guard';
import { quienEs } from '@/lib/quien-es';
import { catalogoIncluye } from '@/lib/config';
import { parsearEnlaceDrive } from '@/lib/drive-enlace';

export const dynamic = 'force-dynamic';

/**
 * Workspace mutations, executed server-side.
 *
 * Why this exists: every write used to happen from the browser with the
 * publishable anon key. That made `transitionIdeaStatus`'s role check a
 * suggestion — the comment in that function claimed a hand-crafted request
 * could not skip states, and it absolutely could, because the only thing
 * standing between the request and the table was code running on the machine
 * making it. The fix is not a better client-side check; it is for the check to
 * happen where the client cannot edit it.
 *
 * Authorization here is the session's role in `rr_hub_access`, never a value
 * posted by the caller. RLS stays on as the second layer.
 */
/**
 * El rol lo decide `rolEnProyecto` (`project-guard.ts`), que es el mismo
 * resolvedor que usan la página y los votos. Ahí vive también la lista de
 * emergencia `SUPER_ADMIN_EMAILS` (misma variable y mismo significado que
 * `admin-guard.ts`): un super admin es `owner`, el techo de la escalera que ya
 * existe, no un permiso nuevo.
 */

function error(message: string, status: number) {
  return NextResponse.json({ error: message }, { status });
}

function unauthorized() {
  // Un solo mensaje para "no entraste" y para "no tienes acceso aquí": responder
  // distinto a cada caso sería una forma de averiguar quién tiene acceso a qué.
  //
  // El texto ya no dice "sesión" porque no hay ninguna. La puerta es un código
  // por cliente, y cuando esto salía significaba una de dos cosas que se veían
  // igual desde fuera: que no habías entrado, o que habías entrado y el rol
  // salía vacío. Un 401 que no dice cuál de las dos es no dice nada.
  // MEDIDO 2026-10-04: con acceso libre este camino no se alcanza. El mensaje
  // se deja coherente con el modelo nuevo en vez de Speaking de una puerta que
  // ya no hay: «Entra con el codigo de tu cliente» era verdad hasta el
  // 2026-10-04 y ya no lo es.
  return error('No se pudo comprobar tu acceso a esa operacion.', 403);
}

/**
 * YA NO HAY MODO ABIERTO.
 *
 * Existió entre 2026-09-26 y 2026-09-28: mientras el login de Google peleaba
 * con Medellín Guide por la sesión de Supabase, una variable de entorno
 * apagaba la puerta y el hub quedaba abierto para cualquiera con la URL.
 *
 * Se quitó porque la puerta ya no es una sesión de Supabase. Ahora es un código
 * de cuatro dígitos por cliente, y la variable `NEXT_PUBLIC_AUTH_ENABLED` que
 * lo apagaba no la controla: en Vercel no está puesta, así que `ABIERTO` salía
 * `true` siempre. El hub se creía abierto por un interruptor que ya no
 * controlaba nada — y `unauthorized()` tiraba un 401 a quien entraba bien, con
 * un mensaje que además hablaba de una "sesión" que no existe.
 *
 * La consecuencia de dejarlo como estaba: la puerta de `/login` abría, el
 * tablero cargaba, y todo lo que se intentaba escribir rebotaba con un 401 que
 * no señalaba su causa. Un 401 sin causa es un apagón, no un permiso.
 *
 * Lo que decide ahora si una petición vale es la cookie firmada
 * (`hub-session.ts`) y el guard (`project-guard.ts`). No hay interruptor que
 * apagar, y esa es la diferencia entre una puerta y una puerta con un botón de
 * "abrir" que nadie vigila.
 */

/** Quien figura en las piezas cuando la subida no trae id resuelto. */

async function context(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !anonKey || !serviceKey) {
    return { response: error('El servidor no tiene la configuración de Supabase.', 500) as NextResponse };
  }

  // El service client es quien escribe. Ya no hay cliente anónimo para quien
  // llama: con la puerta por código el RLS no tiene contra qué comparar, y
  // mandar un `authorization` vacío no abría nada, solo hacía ruido.
  const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

  // La puerta es un código por cliente (2026-09-28): la identidad viene de la
  // cookie firmada del hub. Se resuelve el `user_id` DESDE el correo, porque
  // `rr_hub_profiles.id` sigue siendo la PK pero ya no hay sesión de Supabase
  // que lo dé. Buscar por correo es la misma fila y no depende de que exista
  // una cuenta en `auth.users`.
  //
  // MEDIDO 2026-10-04 — LA AUTORIDAD ES LA COOKIE, Y SOLO LA COOKIE.
  //
  // Entre el 2026-10-03 y hoy, `comment`, `vote` y luego toda acción aceptaban
  // como identidad un perfil que el navegador declaraba en el cuerpo
  // (`actorProfile`, `voterProfile`, `authorProfile`). Eso no es una identidad:
  // es una cadena que quien pide el permiso escribe. Escribir el correo de otra
  // persona en el cuerpo concedía lo que esa persona concede — mientras su fila
  // existiera, que es justo el caso normal.
  //
  // Ahora sin cookie firmada no hay identidad, y sin identidad no se escribe.
  // Lo que el cuerpo traiga de más se ignora: el navegador viejo que todavía
  // mande esos campos no rompe, simplemente no consigue nada con ellos.
  const sesion = await quienEs();
  if (!sesion) {
    return {
      supabase: service, service, userId: null, email: null,
      proyecto: null, cabeceras: request.headers,
    };
  }
  const { data: perfil } = await service
    .from('rr_hub_profiles')
    .select('id')
    .ilike('email', sesion.email)
    .maybeSingle();
  // Cookie válida SIN fila en `rr_hub_profiles` (un correo que la base no
  // conoce): no hay `user_id` que atar a ninguna escritura. Se devuelve la
  // petición sin identidad y `resolverRol` la niega con el mismo 403 que a
  // quien no entró — responder distinto diría quién está en la base.
  if (!perfil) {
    return {
      supabase: service, service, userId: null, email: null,
      proyecto: null, cabeceras: request.headers,
    };
  }

  // Lectura y escritura van por el service client, siempre. El RLS ya no decide
  // nada aquí porque ya no hay identidad de Supabase que comparar; lo que
  // autoriza es el guard de cada mutación, que corre con estos mismos datos.
  return {
    supabase: service, service, userId: perfil.id, email: sesion.email, proyecto: sesion.proyecto,
    // Lo que el servidor LEYO de la peticion, no lo que el navegador pidio. La
    // cabecera se lee aqui, una vez, y de aqui sale el `origen`: ningun
    // `body.origen` se consulta en ningun sitio.
    cabeceras: request.headers,
  };
}

/** El proyecto al que pertenece una idea. `null` si la idea no existe. */
async function projectIdDeIdea(supabase: SupabaseClient, ideaId: string): Promise<string | null> {
  const { data } = await supabase
    .from('rr_hub_ideas')
    .select('project:rr_hub_projects!inner(id)')
    .eq('id', ideaId)
    .maybeSingle();
  return (data?.project as { id?: string } | undefined)?.id ?? null;
}

/**
 * El rol de quien llama sobre UNA idea, sobre un proyecto, o ninguno.
 *
 * Única fuente: la cookie firmada. `ctx.userId` y `ctx.email` los leyó el
 * servidor de esa cookie, y el rol sale de `rr_hub_access` a través de
 * `rolEnProyecto` — el MISMO resolvedor que usan la página, el layout y los
 * votos. Antes había un segundo camino: el correo que el navegador declaraba en
 * `body.actorProfile`, contrastado con la misma tabla. Eso no era una identidad,
 * era una petición: con el correo de otra persona en el cuerpo se obtenía su
 * rol. Se eliminó con su función (`roleForPerfilElegido`).
 *
 * `sin_rol` no existe en `ROLE_KEYS`, así que se traduce a `null`: sin fila de
 * acceso no hay nada que conceder, y la respuesta es el mismo 403 que "no
 * entraste" (no se distingue quién tiene acceso a qué).
 */
async function proyectoEnCatalogo(supabase: SupabaseClient, projectId: string): Promise<boolean> {
  const { data } = await supabase
    .from('rr_hub_projects').select('slug').eq('id', projectId).maybeSingle();
  const slug = (data as { slug?: unknown } | null)?.slug;
  return typeof slug === 'string' && catalogoIncluye(slug);
}

async function resolverRol(ctx: Ctx, ideaId: string): Promise<RoleKey | null> {
  if (!ctx.userId || !ctx.email) return null;
  const projectId = await projectIdDeIdea(ctx.supabase, ideaId);
  if (!projectId) return null;
  if (!(await proyectoEnCatalogo(ctx.supabase, projectId))) return null;
  const veredicto = await rolEnProyecto(projectId);
  return veredicto.rol === 'sin_rol' ? null : veredicto.rol;
}

/** Lo mismo que `resolverRol`, para las acciones que no van sobre una idea. */
async function rolParaProyecto(ctx: Ctx, projectId: string): Promise<RoleKey | null> {
  if (!ctx.userId || !ctx.email) return null;
  const veredicto = await rolEnProyecto(projectId);
  return veredicto.rol === 'sin_rol' ? null : veredicto.rol;
}

type Body = Record<string, unknown>;

/** The three things every action needs: the caller's own client, the service client, and who they are. */
type Ctx = {
  supabase: SupabaseClient;
  service: SupabaseClient;
  userId: string | null;
  email: string | null;
  /**
   * Slug del cliente con el que entraste, ej. 'c2ls'. MEDIDO 2026-10-03:
   * faltaba aquí y por eso `asset` no podía comprobar que una idea fuera del
   * cliente de quien llama — el bypass está documentado en la acción.
   */
  proyecto: string | null;
  /** Las cabeceras REALES de la petición, leídas en el servidor. */
  cabeceras: Headers;
};

/**
 * La cabecera que declara el origen. Vive aquí y no en el cuerpo del POST para
 * que el valor no viaje en el JSON que cualquiera puede replicar desde otro
 * script: leerla obliga a estar en el servidor.
 */
export const CABEZA_ORIGEN = 'x-rr-origen';

const str = (value: unknown, max = 4000) => (typeof value === 'string' ? value.trim().slice(0, max) : '');

/** Las etapas reales de `rr_hub_assets.asset_stage` (CHECK de la tabla). */
const ETAPAS_ASSET = new Set([
  'reference_brief', 'script', 'raw', 'edit_v1', 'edit_v2', 'edit_final', 'publication_evidence',
]);

/** POST /api/workspace/transition — move an idea between states. */
export async function POST(request: NextRequest) {
  const route = request.nextUrl.pathname;
  const action = route.split('/').pop() ?? '';

  const ctx = await context(request);
  if ('response' in ctx) return ctx.response;
  const { service, supabase, userId, email } = ctx;

  let body: Body;
  try { body = (await request.json()) as Body; } catch { return error('Cuerpo JSON inválido.', 400); }

  // Creating an idea is the one action that has no idea to authorise against,
  // so it is handled before the ideaId requirement. The roster joins it: it also
  // has no idea, and asking for one would 400 before ever getting to the lookup.
  if (action === 'create-idea') return createIdea(body, ctx);
  if (action === 'roster') return roster(body, ctx);
  // El rol real del perfil elegido, para que la ficha muestre sus botones. Va
  // aparte de la página porque el perfil vive en `localStorage`: el servidor
  // renderiza sin él y no puede saber, al pintar, quién va a mirar.
  // El rol real, para que la ficha muestre sus botones. Es DIAGNÓSTICO: el
  // resolvedor es el mismo que el de la página (`rolEnProyecto`), así que dice
  // lo que la API hará. Nunca lo que el navegador pida en el cuerpo.
  if (action === 'mi-rol') return miRol(body, ctx);

  const ideaId = str(body.ideaId, 64);
  if (!ideaId) return error('Falta ideaId.', 400);

  // TODA mutación exige sesión, y la sesión es la cookie firmada.
  //
  // Esta línea es la que cierra la rama vieja: sin cookie, `context()` devolvía
  // `abierto: true` y con él un rol `owner` para cualquier acción, o sea que
  // cualquiera con la URL podía aprobar, mover, editar y borrar. El cuerpo
  // tampoco aporta identidad: si un navegador viejo manda `actorProfile`, se
  // ignora — no rompe, pero no concede nada.
  if (!userId || !email) return unauthorized();
  const role = await resolverRol(ctx, ideaId);
  if (!role) return unauthorized();

  if (action === 'transition') {
    const to = str(body.toStatus, 40) as WorkflowStatus;
    const from = str(body.fromStatus, 40) as WorkflowStatus;
    if (!to || !from) return error('Faltan fromStatus o toStatus.', 400);

    // The one authority on legal moves, now on the server.
    const permitted = allowedTransitions(role, from).some((move) => move.to === to);
    if (!permitted) return error(`El rol ${ROLE_LABEL[role]} no puede pasar de ${from} a ${to}.`, 403);

    const { data: current, error: readError } = await supabase
      .from('rr_hub_ideas').select('status').eq('id', ideaId).maybeSingle();
    if (readError) return error(readError.message, 500);
    if (!current) return error('La idea no existe.', 404);
    // The browser's idea of `from` is not trusted: read the real one.
    if (current.status !== from) return error(`La idea ya no está en ${from} (está en ${current.status}). Recarga.`, 409);

    const { error: updateError } = await service
      .from('rr_hub_ideas').update({ status: to, updated_at: new Date().toISOString() }).eq('id', ideaId);
    if (updateError) return error(updateError.message, 500);

    const { error: eventError } = await service.from('rr_hub_events').insert({
      idea_id: ideaId, from_status: from, to_status: to,
      comment: str(body.note, 1000) || null,
      // Las dos columnas de atribución, y las dos verificables: `actor_id` es el
      // `user_id` que salió de la cookie y `actor_label` lleva el correo de la
      // misma cookie. Sin sesión no se llega aquí, así que no hay evento sin
      // quién.
      actor_id: userId,
      actor_label: `${email} · ${ROLE_LABEL[role]}`,
    });
    if (eventError) return error(eventError.message, 500);
    return NextResponse.json({ success: true });
  }

  if (action === 'script') {
    if (!PUEDE_ESCRIBIR_GUION.includes(role)) {
      return error('Tu rol no escribe el guion. Pídeselo a quien/edite la pieza.', 403);
    }
    const script = str(body.script, 60_000);
    if (!script) return error('El guion está vacío.', 400);
    const { error: saveError } = await service.rpc('rr_hub_save_script', {
      p_idea_id: ideaId,
      p_script_content: script,
      p_saved_by: ctx.userId ?? null,
      p_actor_label: ROLE_LABEL[role],
    } as never);
    if (saveError) return error(`No se pudo guardar el guion y su revision: ${saveError.message}`, 500);
    return NextResponse.json({ success: true });
  }

  if (action === 'script-history') {
    if (!PUEDE_ESCRIBIR_GUION.includes(role)) {
      return error('Tu rol no consulta el historial de guion.', 403);
    }
    const ideaId = str(body.ideaId, 64);
    if (!ideaId) return error('Falta la idea.', 400);
    // Misma regla que la acción `asset`: la idea tiene que pertenecer al
    // cliente de la URL, o un ideaId de otro cliente devolvía su historial.
    const { data: ideaConProyecto, error: ideaProyectoError } = await supabase
      .from('rr_hub_ideas')
      .select('project:rr_hub_projects!inner(slug)')
      .eq('id', ideaId)
      .maybeSingle();
    if (ideaProyectoError) return error('No se pudo comprobar el cliente de la idea.', 500);
    const proyectoRelacionado = ideaConProyecto?.project as { slug?: string } | { slug?: string }[] | undefined;
    const slugIdea = Array.isArray(proyectoRelacionado) ? proyectoRelacionado[0]?.slug : proyectoRelacionado?.slug;
    if (!slugIdea) return error('Esa idea no existe.', 404);
    // Sin el `ctx.proyecto &&` de antes: con sesión, `ctx.proyecto` es el
    // cliente de la cookie y la comparación siempre se hace. El `&&` dejaba
    // pasar cualquier idea si el slug venía nulo, o sea que la comprobación
    // existía solo cuando ya había algo con lo que comparar.
    if (slugIdea !== ctx.proyecto) {
      return error('Esa idea no es de tu cliente.', 403);
    }
    const { data, error: historyError } = await service
      .from('rr_hub_script_versions')
      .select('id, script_content, version_number, created_at')
      .eq('idea_id', ideaId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (historyError) return error(historyError.message, 500);
    const versions = (data ?? []).map((version) => ({
      id: version.id,
      content: version.script_content,
      version_label: `v${version.version_number}`,
      created_at: version.created_at,
    }));
    return NextResponse.json({ success: true, versions });
  }

  if (action === 'roster') return roster(body, ctx);

  /**
   * Editar los datos de la pieza.
   *
   * Existía un hueco real: se podía crear una idea, moverla de fase, escribir el
   * guion, comentar y asignar responsable, pero NO corregir un campo. Una pieza
   * creada sin referencia se quedaba así para siempre — 6 de 26 en Wundeer, y
   * dos de ellas ya estaban en `approved` y `ready_to_publish`, o sea a punto de
   * salir sin la referencia que el brief da por hecha.
   *
   * Decisiones:
   *
   * - Solo una lista blanca de columnas. El body dice QUÉ cambiar, no EN QUÉ
   *   columna: mandar `{"status": "published"}` no cambia nada, porque `status`
   *   no está en la lista. `status`, `code`, `project_id`, `created_by` y
   *   `created_at` quedan fuera a propósito: tienen acciones propias con sus
   *   propias reglas.
   * - La URL se valida antes de guardar. Un `javascript:` o un `data:` en
   *   `reference_urls` llegaría a la ficha y a `ReferenceWithBrief`; solo se
   *   acepta `http` y `https`, y se exige que tenga host.
   * - No se escribe evento. Como el guion: corregir un campo no es un cambio de
   *   fase, y un evento con `from_status = to_status` por cada coma sería ruido
   *   en la trazabilidad.
   */
  if (action === 'update') {
    // Lista positiva, no "bloquear al que no puede". La negativa dejaba pasar a
    // `client_approver` (rol de aprobar) y a cualquier rol con una errata en la
    // base. Lo que no está en la lista, no edita.
    if (!PUEDE_EDITAR.includes(role)) {
      return error('Tu rol no edita la pieza. Puedes comentar para pedir el cambio.', 403);
    }

    // `null` vale: es como se BORRA un campo (quitar una fecha, quitar un
    // enlace). Sin él en el tipo, no se puede limpiar nada.
    const cambios: Record<string, string | string[] | null> = {};

    if ('title' in body) {
      const titulo = str(body.title, 200);
      if (!titulo) return error('El título no puede quedar vacío.', 400);
      cambios.title = titulo;
    }

    for (const [campo, largo] of [
      ['description', 2000],
      ['objective', 1000],
      ['camera_brief', 2000],
      ['talent_brief', 2000],
      ['edit_brief', 2000],
    ] as const) {
      if (campo in body) {
        const bruto = body[campo];
        if (bruto !== null && typeof bruto !== 'string') {
          return error(`El campo ${campo} debe ser texto.`, 400);
        }
        const valor = typeof bruto === 'string' ? bruto.trim().slice(0, largo) : '';
        // Un vacío explícito limpia el campo; un campo omitido ni se toca.
        cambios[campo] = valor || null;
      }
    }

    if ('referenceUrls' in body) {
      const crudo = Array.isArray(body.referenceUrls) ? body.referenceUrls : [body.referenceUrls];
      const validas: string[] = [];
      for (const u of crudo) {
        const texto = str(u, 500);
        if (!texto) continue;
        let parseada: URL;
        try {
          parseada = new URL(texto.trim());
        } catch {
          return error(`"${texto}" no es una dirección válida.`, 400);
        }
        // Solo http(s). Un `javascript:` en la referencia se ejecutaría al
        // pincharla, así que no se guarda aunque "parezca" una URL.
        if (parseada.protocol !== 'http:' && parseada.protocol !== 'https:') {
          return error(`Solo se aceptan direcciones http o https. "${texto}" es ${parseada.protocol}`, 400);
        }
        if (!parseada.host) return error(`"${texto}" no tiene dominio.`, 400);
        validas.push(parseada.toString());
      }
      // Guardar la lista vacía SÍ vale: es como se quita una referencia mala.
      cambios.reference_urls = validas;
    }

    /**
     * MEDIDO 2026-10-01: la fecha de salida y el enlace de publicación son
     * columnas que existen y funcionan (`due_at`, `published_url`), pero el
     * endpoint no las aceptaba. La pantalla de publicaciones lo decía así:
     *
     *   "…lo que todavía no se puede registrar es la fecha de salida y el
     *    enlace de publicación… esa migración NO está aplicada en la base."
     *
     * La columna no era el problema: nadie había conectado el campo. Con esto,
     * 58 ideas vivas pueden pasar de una cola sin fecha a un plan.
     *
     * La fecha se VALIDA antes de guardarse. Una fecha inválida en `due_at`
     * revienta la consulta entera, y con ella todos los demás campos del mismo
     * formulario: alguien que escribe mal la fecha pierde el título, el
     * objetivo y los briefs. Se devuelve 400 nombrando el campo.
     */
    if ('dueAt' in body) {
      const crudo = str(body.dueAt, 40);
      if (!crudo) {
        // Vacío explícito vale: es cómo se quita la fecha.
        cambios.due_at = null;
      } else {
        const fecha = new Date(crudo);
        if (Number.isNaN(fecha.getTime())) {
          return error(`"${crudo}" no es una fecha válida.`, 400);
        }
        cambios.due_at = fecha.toISOString();
      }
    }

    if ('publishedUrl' in body) {
      const crudo = str(body.publishedUrl, 500);
      if (!crudo) {
        // Vacío vale: la pieza sale pero todavía no se ha publicado.
        cambios.published_url = null;
      } else {
        let parseada: URL;
        try {
          parseada = new URL(crudo.trim());
        } catch {
          return error(`"${crudo}" no es una dirección válida.`, 400);
        }
        // Solo http(s), por lo mismo que las referencias: un `javascript:` en
        // el enlace de salida se ejecuta al pincharlo.
        if (parseada.protocol !== 'http:' && parseada.protocol !== 'https:') {
          return error(`Solo se aceptan direcciones http o https. "${crudo}" es ${parseada.protocol}`, 400);
        }
        if (!parseada.host) return error(`"${crudo}" no tiene dominio.`, 400);
        cambios.published_url = parseada.toString();
      }
    }

    if (!Object.keys(cambios).length) {
      return error('No hay nada que actualizar.', 400);
    }

    const { error: updateError } = await service
      .from('rr_hub_ideas')
      .update({ ...cambios, updated_at: new Date().toISOString() })
      .eq('id', ideaId);
    if (updateError) return error(updateError.message, 500);

    return NextResponse.json({ success: true, actualizado: Object.keys(cambios) });
  }

  /**
   * Votar una idea en revisión interna.
   *
   * Lo que pidió Santiago el 2026-09-28: que la idea pase por revisión interna
   * con votación antes de mandarse al cliente, y que en la ficha se vea cuántas
   * votaciones lleva.
   *
   * Decisiones que no son obvias:
   *
   * - El votante ES la sesión. Antes de encender el acceso, el hub estaba
   *   abierto y la identidad la daba un token opaco que el navegador generaba la
   *   primera vez, sin nombre ni correo: eso era un clic, no un voto. Ahora el
   *   voto es de quien tiene la cookie firmada, y su fila tiene que existir,
   *   estar activa y ser del equipo o del proyecto.
   *
   * - Se puede CAMBIAR el voto, no solo emitirlo. Un voto irrevocable obliga a
   *   acertar la primera vez; la `unique (idea_id, voter_token)` es la que impide
   *   que dos clics seguidos cuenten como dos personas.
   *
   * - La regla es MAYORÍA SIMPLE (más `yes` que `no`), la que eligió Santiago. Se
   *   calcula aquí y no con un CHECK en la tabla porque depende del conteo, y un
   *   CHECK no puede contar filas de otra tabla.
   *
   * - Quien puede votar: los tres requisitos juntos —sesión, lista blanca del
   *   equipo, fila activa—. El correo sale de la SESIÓN del servidor, nunca del
   *   cuerpo de la petición: aceptar `voterEmail` del cliente sería votar en
   *   nombre de otro con una línea de código. La base lo repite por su cuenta en
   *   `rr_hub_can_vote_by_email()`, dentro de la política de la tabla, para que
   *   la regla no dependa de que esta ruta se mantenga.
   */
  if (action === 'vote') {
    const token = str(body.voterToken, 100);
    if (!token) return error('Falta el token de votante.', 400);

    // Las cuatro respuestas, no dos. Santiago, 2026-09-29: hacía falta poder
    // decir "ni sí ni no, hay que cambiar algo" dentro de la votación, y poder
    // dejar una nota sin bloquear.
    //
    // La lista sale de `flow.ts` (DECISIONES_VOTO), no de una comparación
    // escrita aquí: si el dominio crece y esta validación no, la base acepta un
    // valor que el conteo no reconoce y la votación se queda trabada sin error.
    const decision = str(body.decision, 10) as DecisionVoto;
    if (!DECISIONES_VOTO.includes(decision)) {
      return error('La respuesta debe ser "yes", "no", "change" o "note".', 400);
    }

    // `change` y `note` son inútiles sin texto, y aquí se comprueba antes de
    // tocar la base. El mismo requisito está como `check` en la tabla: que la
    // interfaz pueda romperse no significa que el dato pueda entrar roto.
    const nota = str(body.note, 800);
    if ((decision === 'change' || decision === 'note') && !nota) {
      return error(
        decision === 'change'
          ? 'Pedir un cambio sin decir cuál no sirve de nada. Escribe qué hay que cambiar.'
          : 'La nota va vacía. Escribe lo que quieras que sepas.',
        400,
      );
    }

    // MEDIDO 2026-10-04: `project_id` se pide aquí porque más abajo se comprueba
    // el acceso del cliente a ESTE proyecto. Antes solo se pedía `status` y la
    // idea no traía el proyecto, así que no había contra qué comprobar nada.
    const { data: idea, error: ideaError } = await supabase
      .from('rr_hub_ideas').select('status, project_id').eq('id', ideaId).maybeSingle();
    if (ideaError) return error(ideaError.message, 500);
    if (!idea) return error('La idea no existe.', 404);

    // Solo se vota lo que está abierto a votación. Aceptar votos en `draft` o en
    // `pending_approval` dejaría votos fantasma de una votación que ya se cerró.
    if (idea.status !== 'voting') {
      return error(`Esta idea no está en votación (está en ${idea.status}).`, 409);
    }

    // La identidad del voto es la cookie firmada, y solo la cookie.
    //
    // Historia, porque el remedio anterior era peor que la enfermedad: entre el
    // 2026-10-03 y el 2026-10-04 el voto se identificó con `body.voterProfile`,
    // el perfil que el navegador declaraba para que pudiera votar quien no tenía
    // sesión. Se comprobaba contra la base —pero la base dice que sí, porque la
    // fila de ese correo existe—, así que escribir el correo de otra persona en
    // el cuerpo era emitir su voto.
    //
    // Ahora `email` sale de la cookie (`context()` la leyó del servidor) y el
    // cuerpo no aporta identidad. Lo único que el navegador sigue aportando es
    // `voterToken`, y solo sirve para no duplicar el voto del mismo aparato:
    // la fila es `UNIQUE (idea_id, voter_token)`.
    //
    // Las tres condiciones siguen comprobándose contra la base: la fila de ese
    // correo existe, está activa, y es del equipo o tiene acceso al proyecto.
    const identidad = email;

    const { data: enEquipo } = await service
      .from('rr_hub_profiles')
      .select('id, email, is_team_member, is_active')
      .ilike('email', identidad)
      .maybeSingle();
    if (!enEquipo) {
      return error('Ese correo no está en la lista del equipo.', 403);
    }
    if (!enEquipo.is_active) {
      return error('Tu fila está desactivada, así que por ahora no cuentan tus votos.', 403);
    }

    // MEDIDO 2026-10-04, Santiago: «crea dos perfiles para el cliente para que se
    // puedan reconocer como tal y votar». El bloqueo de `is_team_member` impedía
    // justo eso: el cliente ve el tablero, puede opinar sobre lo que le
    // muestran, y el servidor le decía que no era del equipo.
    //
    // Ahora hay DOS clases de quien puede votar, y las dos se comprueban contra
    // la base, nunca contra el cuerpo de la petición:
    //
    // 1. El EQUIPO: `is_team_member = true`. Vota en cualquier cliente.
    // 2. El CLIENTE: `is_team_member = false` pero con fila en `rr_hub_access`
    //    para ESTE proyecto. Vota solo aquí.
    //
    // Lo que sigue igual: se busca la fila por correo, una fila desactivada no
    // vota, y el correo que se guarda es el de la BASE, nunca el que vino en el
    // cuerpo. Escribir el de otra persona sigue sin votar en su nombre.
    if (!enEquipo.is_team_member) {
      const { data: acceso } = await service
        .from('rr_hub_access')
        .select('role_in_project')
        .eq('user_id', enEquipo.id)
        .eq('project_id', idea.project_id)
        .maybeSingle();
      if (!acceso) {
        return error(
          'Tu cuenta existe pero no tienes acceso a este cliente. Pídeselo a quien administra el hub.',
          403,
        );
      }
    }
    const votanteEmail: string = enEquipo.email;

    // Se marca como visto para que el tablero pueda decir quién está en línea.
    await service
      .from('rr_hub_profiles')
      .update({ last_seen_at: new Date().toISOString() })
      .eq('id', enEquipo.id);

    // Upsert en vez de insert: cambiar la respuesta es legítimo, duplicarla no.
    // La nota solo se guarda en `change` y `note`; en `yes` y `no` se manda a
    // null para que un voto anterior con nota no se quede pegado a un "sí".
    const { error: voteError } = await service.from('rr_hub_votes').upsert(
      {
        idea_id: ideaId,
        voter_token: token,
        decision,
        voter_email: votanteEmail,
        note: decision === 'change' || decision === 'note' ? nota : null,
      },
      { onConflict: 'idea_id,voter_token' },
    );
    if (voteError) return error(voteError.message, 500);

    // El conteo se relee de la tabla, nunca se calcula con lo que el cliente dijo.
    const { data: votos, error: countError } = await service
      .from('rr_hub_votes').select('decision').eq('idea_id', ideaId);
    if (countError) return error(countError.message, 500);

    const aFavor = (votos ?? []).filter((v) => v.decision === 'yes').length;
    const enContra = (votos ?? []).filter((v) => v.decision === 'no').length;
    const cambiosPedidos = (votos ?? []).filter((v) => frenaLaVotacion(v.decision as DecisionVoto)).length;
    // El detalle, no solo el conteo. Santiago, 2026-09-29: "cuando votas que sí,
    // tu voto se va reflejado como un emoji de manito hacia arriba".
    //
    // Un contador dice "3" y no dice si son tres pulgares o tres cambios. La
    // lista de decisiones es lo que permite pintar un pulgar por persona, y es
    // lo que hace que el voto se vea al instante en vez de tener que suponerlo.
    const detalle = (votos ?? []).map((v) => (v.decision as DecisionVoto));
    const gano = ganoLaVotacion(aFavor, enContra);
    const perdio = perdioLaVotacion(aFavor, enContra);
    const comoVa = estadoVotacion(aFavor, enContra);
    const faltan = votosParaDecidir(aFavor, enContra);

    // El estado al que se mueve la idea lo decide el motor, no esta acción.
    const SALIDA_VOTACION = salidaDeLaVotacion();
    if (!SALIDA_VOTACION) return error('La votación no tiene salida a revisión del cliente.', 500);
    const ESTADO_VOTANDO = idea.status;

    // Un empate, o una votación que todavía no tiene suficientes votos, deja la
    // idea donde está. Nadie avanza por hablar más fuerte, y tampoco por ser el
    // primero en pulsar: hacen falta `VOTOS_NECESARIOS` (tres) para que decida.
    if (gano) {
      const { error: moveError } = await service
        .from('rr_hub_ideas')
        .update({ status: SALIDA_VOTACION, updated_at: new Date().toISOString() })
        .eq('id', ideaId)
        // El `eq` de estado es lo que evita la doble salida: si entre el conteo y
        // esta actualización alguien cerró la votación, no se sobrescribe.
        .eq('status', ESTADO_VOTANDO);
      if (moveError) return error(moveError.message, 500);

      const { data: movida } = await service
        .from('rr_hub_ideas').select('status').eq('id', ideaId).maybeSingle();
      if (movida?.status === SALIDA_VOTACION) {
        // El evento es la traza del porqué, no un detalle: una pieza que se movió
        // sin rastro ya costó una investigación entera. Mismo cierre que
        // `transition`: si no se pudo escribir, la ruta falla en voz alta.
        const { error: eventoGanadoError } = await service.from('rr_hub_events').insert({
          idea_id: ideaId, from_status: ESTADO_VOTANDO, to_status: SALIDA_VOTACION,
          comment: `Aprobada por votación interna: ${aFavor} a favor, ${enContra} en contra (mínimo ${VOTOS_NECESARIOS}).`,
          actor_id: userId,
          actor_label: `${votanteEmail} · VOTACIÓN INTERNA`,
        });
        if (eventoGanadoError) return error(eventoGanadoError.message, 500);
      }
    }

    // Y el espejo: si la votación se decidió en contra, la pieza CAE. Antes esta
    // rama no existía y `perdioLaVotacion()` no se usaba en ningún sitio: tres
    // votos en contra devolvían `votacion: "perdida"` y la idea se quedaba en
    // `voting` para siempre, con la interfaz diciendo una cosa y la base otra.
    // Medido en producción el 2026-09-29.
    if (perdio) {
      const CAIDA = caidaDeLaVotacion();
      if (!CAIDA) return error('La votación no tiene salida de vuelta a revisión interna.', 500);

      const { error: bajaError } = await service
        .from('rr_hub_ideas')
        .update({ status: CAIDA, updated_at: new Date().toISOString() })
        .eq('id', ideaId)
        .eq('status', ESTADO_VOTANDO);
      if (bajaError) return error(bajaError.message, 500);

      const { data: bajada } = await service
        .from('rr_hub_ideas').select('status').eq('id', ideaId).maybeSingle();
      if (bajada?.status === CAIDA) {
        const { error: eventoPerdidoError } = await service.from('rr_hub_events').insert({
          idea_id: ideaId, from_status: ESTADO_VOTANDO, to_status: CAIDA,
          comment: `Descartada por votación interna: ${aFavor} a favor, ${enContra} en contra. Vuelve a revisión interna.`,
          actor_id: userId,
          actor_label: `${votanteEmail} · VOTACIÓN INTERNA`,
        });
        if (eventoPerdidoError) return error(eventoPerdidoError.message, 500);
      }
    }

    if (frenaLaVotacion(decision) && hayCambioPedido(cambiosPedidos)) {
      const REVISION = salidaDelCambioPedido();
      if (!REVISION) return error('La votación no tiene salida de vuelta a revisión interna.', 500);

      // A diferencia de `gano` y `perdio`, esto no depende de un recuento de
      // mínimos: basta con que alguien haya pedido un cambio. Se comprueba que
      // la idea SIGA en votación para no pisar una salida que ya ocurrió.
      const { error: frenoError } = await service
        .from('rr_hub_ideas')
        .update({ status: REVISION, updated_at: new Date().toISOString() })
        .eq('id', ideaId)
        .eq('status', ESTADO_VOTANDO);
      if (frenoError) return error(frenoError.message, 500);

      const { data: frenada } = await service
        .from('rr_hub_ideas').select('status').eq('id', ideaId).maybeSingle();
      if (frenada?.status === REVISION) {
        await service.from('rr_hub_events').insert({
          idea_id: ideaId, from_status: ESTADO_VOTANDO, to_status: REVISION,
          comment: `Cambio pedido en la votación (${cambiosPedidos}). Vuelve a revisión interna: ${nota}`,
          actor_id: userId,
          actor_label: `${votanteEmail} · VOTACIÓN INTERNA`,
        });
      }
    }

    return NextResponse.json({
      success: true, decision, aFavor, enContra, gano,
      // `estado` es el estado real, no el esperado: se relee de la base, así que
      // si la votación no decidió, la respuesta lo dice en vez de dejar creer que
      // la pieza se movió. `votacion` y `faltan` son para el texto que lo explica:
      // sin ellos, quien vota ve "1 a favor" y no sabe si eso decidía algo.
      estado: gano
        ? SALIDA_VOTACION
        : perdio
          ? caidaDeLaVotacion() ?? idea.status
          : frenaLaVotacion(decision) && hayCambioPedido(cambiosPedidos)
            ? salidaDelCambioPedido() ?? idea.status
            : idea.status,
      votacion: comoVa,
      faltan,
      minimo: VOTOS_NECESARIOS,
      // Cuántos cambios se han pedido. La interfaz lo dice, porque la pieza acaba
      // de volver a revisión interna y el equipo tiene que saber por qué.
      cambiosPedidos,
      // La lista completa de respuestas, para pintar un emoji por persona.
      detalle,
    });
  }

  /**
   * Asignar responsable.
   *
   * Nombrar responsable quedaba como un cambio sin dueño: nadie sabía a quién
   * preguntarle por la pieza. Esta acción deja que se nombre a una persona REAL
   * del roster, y escribe esa persona en `rr_hub_ideas.created_by`, que es la
   * columna que ya existía para eso y nunca se usaba. El evento lleva `actor_id`
   * y `actor_label` de quien asigna, leídos de la cookie.
   *
   * La autoridad NO viene del body: el `userId` se resuelve contra
   * `rr_hub_access` en el servidor, y se comprueba que esa persona tenga acceso
   * al proyecto. Mandar un id inventado desde el navegador no asigna nada.
   *
   * No es un `transition`, así que no valida contra `allowedTransitions()`: es
   * metadata, no un cambio de fase. Aun así exige `owner`, porque nombrar a
   * alguien como responsable de una pieza es una decisión de dirección.
   */
  /**
   * Archivar una idea (quitarla del tablero).
   *
   * La ruta interna conserva el nombre histórico `borrar` por compatibilidad,
   * pero la operación es ARCHIVAR: la fila se queda, con `archived_at` y
   * `archived_by`, y desaparece del tablero. No es un `DELETE` físico.
   *
   * - Un `DELETE` en cascada se llevaría los votos y los comentarios. Una pieza
   *  que se aprobó con tres sí y luego desaparece deja de tener resultado, y nadie
   *  puede reconstruir por qué salió.
   * - Nadie puede deshacer un `DELETE`. Con varias personas trabajando, archivar
   *  conserva la historia y permite recuperarla.
   *
   * Solo se archiva mientras la pieza es de la casa: lo decide
   * `PUEDE_BORRAR_ESTADOS` en `flow.ts` (`draft` e `internal_review`). Si la
   * pieza ya se votó, se produjo o salió, responde 409.
   *
   * El permiso NO viene del body: es el rol que el servidor resolvió con
   * `resolverRol` desde la cookie firmada, y solo `owner` pasa `PUEDE_BORRAR`.
   */
  if (action === 'borrar') {
    const ideaId = str(body.ideaId, 64);
    if (!ideaId) return error('Falta la idea.', 400);

    if (!PUEDE_BORRAR.includes(role)) {
      return error('Solo Dirección puede archivar ideas (quitarlas del tablero). Si una pieza sobra, avísame y la archivo.', 403);
    }

    const { data: idea, error: errorIdea } = await service
      .from('rr_hub_ideas')
      .select('id, status, title, archived_at')
      .eq('id', ideaId)
      .maybeSingle();
    if (errorIdea) {
      console.error('[borrar] no se pudo leer la idea:', errorIdea.message);
      return error('No pudimos comprobar la idea.', 500);
    }
    if (!idea) return error('Esa idea ya no existe.', 404);
    if (idea.archived_at) return NextResponse.json({ ok: true, yaArchivada: true, mensaje: 'Esa idea ya estaba fuera del tablero.' });

    if (!PUEDE_BORRAR_ESTADOS.includes(idea.status as WorkflowStatus)) {
      return error(
        `"${idea.title}" ya no está en borrador ni en revisión interna: está en ${idea.status}. Se archiva para no perder los votos ni los comentarios; la idea sigue guardada.`,
        409,
      );
    }

    const { data: archivada, error: errorArchivar } = await service
      .from('rr_hub_ideas')
      .update({ archived_at: new Date().toISOString(), archived_by: userId })
      .eq('id', ideaId)
      // `.is()`, NO `.eq(..., null)`. PostgREST traduce `.eq(col, null)` a
      // `col=eq.null`, que busca la cadena de texto "null" y no casa con el valor
      // NULL. Con `.eq` no se actualizaba ninguna fila, `maybeSingle()` devolvía
      // null y la API respondía 500 sin archivar nada. `.is()` sí genera
      // `col=is.null`, que es lo que hace falta para el "solo si sigue viva".
      .is('archived_at', null)
      .select('id, archived_at')
      .maybeSingle();
    if (errorArchivar || !archivada) {
      console.error('[borrar] no se pudo archivar:', errorArchivar?.message);
      return error('No pudimos archivar la idea.', 500);
    }

    // La trazabilidad necesita un evento. Sin él, la idea desaparece del tablero
    // y nadie sabe que existió ni quién la quitó.
    //
    // `rr_hub_events` no tiene columna `kind`: el tipo de evento se deduce de
    // `from_status` contra `to_status`. Como archivar NO cambia la fase, el
    // evento va con la fase igual en ambos lados y el texto dice qué pasó. Es la
    // misma convención que usa `assign`: un cambio de metadata se registra con
    // `from_status = to_status` y la interfaz lo marca como "sin cambio de fase".
    await service.from('rr_hub_events').insert({
      idea_id: ideaId,
      actor_id: userId,
      actor_label: `${email} · ${ROLE_LABEL[role]}`,
      from_status: idea.status,
      to_status: idea.status,
      comment: `Archivada del tablero por ${email}`,
    });

    return NextResponse.json({
      ok: true,
      archivada: true,
      mensaje: `"${idea.title}" quedó archivada y fuera del tablero. La idea y su historial siguen guardados.`,
    });
  }

  if (action === 'assign') {
    if (role !== 'owner') return error(`Solo el owner puede asignar responsable. Tu rol es ${ROLE_LABEL[role]}.`, 403);

    const asignado = str(body.userId, 64);
    if (!asignado) return error('Falta el responsable.', 400);

    // El proyecto se resuelve por el slug del body, no desde una variable que
    // no existe en este scope: la comprobación tiene que ser "esta persona tiene
    // acceso a ESTE proyecto", y para eso hace falta el id del proyecto.
    const slug = str(body.projectSlug, 60);
    if (!slug) return error('Falta projectSlug.', 400);
    if (!catalogoIncluye(slug)) return error('Ese proyecto no existe.', 404);
    const { data: proyecto } = await service
      .from('rr_hub_projects').select('id').eq('slug', slug).maybeSingle();
    if (!proyecto) return error('Ese proyecto no existe.', 404);

    const { data: existe } = await service
      .from('rr_hub_access')
      .select('user_id, role_in_project')
      .eq('user_id', asignado)
      .eq('project_id', proyecto.id)
      .maybeSingle();
    if (!existe) return error('Esa persona no tiene acceso a este proyecto.', 400);

    const { data: perfil } = await service
      .from('rr_hub_profiles')
      .select('full_name, email')
      .eq('id', asignado).maybeSingle();

    const { error: updateError } = await service
      .from('rr_hub_ideas')
      .update({ created_by: asignado, updated_at: new Date().toISOString() })
      .eq('id', ideaId);
    if (updateError) return error(updateError.message, 500);

    const nombre = perfil?.full_name ?? 'RR Aliados';

    // `to_status` es NOT NULL y `from_status` es nullable, sin CHECK que
    // compruebe nada: es la tabla de transiciones, no un log genérico. La
    // primera versión mandaba `to_status: null` y el alta entera fallaba con
    // "violates not-null constraint" — la asignación escribía el responsable y
    // el evento se caía, dejando la pieza con un cambio sin rastro.
    //
    // La solución NO es relajar la columna: es escribir el estado REAL de la
    // pieza, para que `from_status = to_status` se lea como "no cambió de fase".
    // Así el evento sigue siendo legible en la línea de tiempo y la tabla
    // conserva su contrato.
    const { data: estadoActual } = await service
      .from('rr_hub_ideas').select('status').eq('id', ideaId).maybeSingle();
    const estado = (estadoActual?.status as string) ?? 'draft';

    const { error: eventError } = await service.from('rr_hub_events').insert({
      idea_id: ideaId, from_status: estado, to_status: estado,
      comment: `Responsable asignado: ${nombre}${perfil?.email ? ` (${perfil.email})` : ''}. No cambió de fase.`,
      actor_label: `${email} · ${ROLE_LABEL[role]}`,
      actor_id: userId,
    });
    if (eventError) return error(eventError.message, 500);

    return NextResponse.json({ success: true, nombre });
  }

  if (action === 'comment') {
    // El autor es quien tiene la cookie firmada, y ningún otro.
    //
    // Historia: entre el 2026-10-03 y el 2026-10-04 el autor salía de
    // `body.authorProfile`, el perfil que el navegador declaraba para que
    // comentara quien no tenía sesión. Eso es una identidad que quien publica
    // escribe: poner el correo de otra persona en el cuerpo publicaba como ella.
    //
    // Ahora `identidad` es el correo de la cookie, y la fila se sigue comprobando
    // contra `rr_hub_profiles` (`is_team_member` e `is_active`): que exista la
    // fila no basta para publicar en su nombre.
    const text = str(body.body, 4000);
    if (!text) return error('El comentario está vacío.', 400);

    const identidad = email;

    const { data: enEquipo } = await service
      .from('rr_hub_profiles')
      .select('id, email, full_name, is_team_member, is_active')
      .ilike('email', identidad)
      .maybeSingle();
    if (!enEquipo) return error('Ese correo no está en la lista del equipo.', 403);
    if (!enEquipo.is_team_member) {
      return error('Tu cuenta existe pero no eres del equipo. Pídeselo a quien administra el hub.', 403);
    }
    if (!enEquipo.is_active) {
      return error('Tu fila está desactivada, así que por ahora no cuentan tus comentarios.', 403);
    }

    // La fila del proyecto se consulta por el id de la IDEA, no por el slug que
    // diga el cuerpo: `ctx.proyecto` es el cliente de la cookie, que no tiene por
    // qué ser el dueño de esta idea, y consultar con ese slug devolvería el rol
    // de otro cliente.
    //
    // El rol del proyecto se comprueba además aquí (la puerta de arriba ya exigió
    // una fila de acceso): un rol que no puede comentar no escribe en el hilo
    // aunque conserve el rol para leer.
    const { data: idea } = await service
      .from('rr_hub_ideas').select('project_id').eq('id', ideaId).maybeSingle();
    const { data: acceso } = idea?.project_id
      ? await service
        .from('rr_hub_access')
        .select('role_in_project')
        .eq('user_id', enEquipo.id)
        .eq('project_id', idea.project_id)
        .maybeSingle()
      : { data: null as { role_in_project: string } | null };
    const rolDelProyecto = (acceso?.role_in_project as RoleKey | undefined) ?? null;
    if (rolDelProyecto && !PUEDE_COMENTAR.includes(rolDelProyecto)) {
      return error('Tu rol no está en el equipo de este proyecto.', 403);
    }

    const nombreAutor = (enEquipo.full_name as string | null) ?? enEquipo.email;
    const { error: insertError } = await service.from('rr_hub_comments').insert({
      idea_id: ideaId, body: text,
      role_label: rolDelProyecto ? ROLE_LABEL[rolDelProyecto] : 'EQUIPO',
      author_label: `${nombreAutor} · EQUIPO`,
    });
    if (insertError) return error(insertError.message, 500);
    return NextResponse.json({ success: true });
  }

  if (action === 'resolve-comment') {
    // Marcar un comentario como resuelto es decir que ya se hizo: es una decisión
    // sobre la pieza, no una opinión. Por eso no es de cualquiera, como comentar.
    // `comment` una rama más arriba sí lo exige; esta se había quedado sin puerta.
    if (!PUEDE_EDITAR.includes(role)) {
      return error('Tu rol no resuelve comentarios. Puedes comentar para pedirlo.', 403);
    }
    const commentId = str(body.commentId, 64);
    if (!commentId) return error('Falta commentId.', 400);
    const { error: updateError } = await service
      .from('rr_hub_comments')
      .update({ resolved_at: isResolved(body.resolved) ? new Date().toISOString() : null })
      .eq('id', commentId)
      .eq('idea_id', ideaId);
    if (updateError) return error(updateError.message, 500);
    return NextResponse.json({ success: true });
  }

  if (action === 'asset') {
    // MEDIDO 2026-10-03: esta accion NUNCA miro a que cliente pertenece la
    // idea. `resolverRol` devuelve el rol de quien llama para ESA idea, asi que
    // el unico filtro real era el path. Reproducido en produccion: con la
    // sesion de Wundeer se registro un asset dentro de una idea de Candilejas y
    // la API respondio `{"success":true}`. Sin esto, con el codigo de Wundeer
    // se cuelgan archivos en la carpeta de Candilejas, igual que ya hacia
    // `/api/subir` con su propio chequeo.
    //
    // El rol no alcanza: tener rol `creator` en Wundeer dice que puedes operar
    // en Wundeer, no que puedas escribir en el banco de Candilejas.
    const { data: ideaConProyecto, error: ideaProyectoError } = await supabase
      .from('rr_hub_ideas')
      .select('project:rr_hub_projects!inner(slug)')
      .eq('id', ideaId)
      .maybeSingle();
    if (ideaProyectoError) return error('No se pudo comprobar el cliente de la idea.', 500);
    const proyectoRelacionado = ideaConProyecto?.project as { slug?: string } | { slug?: string }[] | undefined;
    const slugIdea = Array.isArray(proyectoRelacionado) ? proyectoRelacionado[0]?.slug : proyectoRelacionado?.slug;
    if (!slugIdea) return error('Esa idea no existe.', 404);
    // La comparación se hace siempre: con sesión, `ctx.proyecto` es el cliente
    // de la cookie. El `ctx.proyecto &&` de antes dejaba pasar la escritura cross
    // client cuando el slug del contexto venía nulo.
    if (slugIdea !== ctx.proyecto) {
      return error('Esa idea no es de tu cliente.', 403);
    }

    // The object itself was uploaded by the browser with the session token, so
    // RLS on storage.objects decided whether that was allowed. The service
    // client only writes the metadata row, after checking the path belongs to
    // this idea and to this session.
    //
    // El id de la sesión es parte de la ruta: es lo que ata el objeto a quien lo
    // subió. Sin sesión no se llega aquí, así que no hay ruta que inventar.
    const check = validateAssetPath(str(body.path, 300), ideaId, userId);
    if ('pathError' in check) return error(check.pathError, 400);
    if (check.assetPath.split('/')[0] !== slugIdea) {
      return error('La ruta del archivo no corresponde al cliente de la idea.', 403);
    }

    const { error: insertError } = await service.from('rr_hub_assets').insert({
      idea_id: ideaId,
      asset_stage: str(body.stage, 40) as never,
      storage_path: check.assetPath,
      file_name: str(body.fileName, 200),
      mime_type: str(body.mimeType, 100) || null,
      version_label: str(body.versionLabel, 80),
    });
    if (insertError) return error(insertError.message, 500);
    return NextResponse.json({ success: true, path: check.assetPath });
  }

  if (action === 'drive-link') {
    // Entrega de contenido ya editado como enlace de Google Drive. El rol lo
    // exige la lista canónica de edición, no un valor que mande el navegador.
    if (!PUEDE_EDITAR.includes(role)) {
      return error('Tu rol no adjunta entregas de Drive. Pídeselo a quien edite la pieza.', 403);
    }

    // Misma protección cross-client que `asset`: la idea tiene que pertenecer
    // al cliente de la cookie firmada, no solo al que dice el cuerpo.
    const { data: ideaConProyecto, error: ideaProyectoError } = await supabase
      .from('rr_hub_ideas')
      .select('project:rr_hub_projects!inner(slug)')
      .eq('id', ideaId)
      .maybeSingle();
    if (ideaProyectoError) return error('No se pudo comprobar el cliente de la idea.', 500);
    const proyectoRelacionado = ideaConProyecto?.project as { slug?: string } | { slug?: string }[] | undefined;
    const slugIdea = Array.isArray(proyectoRelacionado) ? proyectoRelacionado[0]?.slug : proyectoRelacionado?.slug;
    if (!slugIdea) return error('Esa idea no existe.', 404);
    if (slugIdea !== ctx.proyecto) {
      return error('Esa idea no es de tu cliente.', 403);
    }

    const stage = str(body.stage, 40);
    if (!stage || !ETAPAS_ASSET.has(stage)) {
      return error('El tipo de entrega no es válido.', 400);
    }
    const fileName = str(body.fileName, 200);
    if (!fileName) return error('Falta el nombre de la entrega.', 400);
    const versionLabel = str(body.versionLabel, 80);
    if (!versionLabel) return error('Falta la versión de la entrega.', 400);

    const enlace = parsearEnlaceDrive(body.externalUrl);
    if (!enlace) {
      return error('El enlace debe ser una URL HTTPS válida de un archivo de Google Drive, no una carpeta.', 400);
    }

    // Solo se guarda la URL canónica validada en `external_url`; no hay bytes
    // proxeados ni `storage_path` que apunte a un objeto inexistente.
    const { error: insertError } = await service.from('rr_hub_assets').insert({
      idea_id: ideaId,
      asset_stage: stage as never,
      storage_path: null,
      external_url: enlace.fallbackUrl,
      file_name: fileName,
      mime_type: null,
      version_label: versionLabel,
    });
    if (insertError) return error(insertError.message, 500);
    return NextResponse.json({ success: true, url: enlace.fallbackUrl });
  }

  return error('Acción desconocida.', 404);
}

const isResolved = (value: unknown) => value === true || value === 'true';

/**
 * The storage path is built by the browser, so it is verified here. It has to
 * sit under this idea's own folder, which is what stops a member of one project
 * from registering an asset inside another's. The session id is part of the
 * path for the same reason: it ties the object to whoever uploaded it.
 */
function validateAssetPath(
  candidate: string,
  ideaId: string,
  userId: string,
): { assetPath: string } | { pathError: string } {
  if (!candidate) return { pathError: 'Falta la ruta del archivo.' };
  if (candidate.includes('..')) return { pathError: 'Ruta inválida.' };

  // <projectSlug>/<ideaId>/<stage>/<sessionId>-<file>
  const parts = candidate.split('/');
  if (parts.length !== 4) return { pathError: 'Ruta inválida.' };
  if (parts[1] !== ideaId) return { pathError: 'La ruta no corresponde a esta idea.' };
  if (!parts[3].startsWith(userId)) return { pathError: 'La ruta no corresponde a tu sesión.' };
  return { assetPath: candidate };
}

/**
 * El rol que la persona tiene AHORA en un proyecto. DIAGNÓSTICO, no autoridad.
 *
 * Existe para que la ficha de una pieza pinte los botones que el servidor va a
 * aceptar: la página se renderiza antes de que el navegador pida nada, así que
 * la ficha pregunta su rol al cargar. El rol que devuelve es el MISMO que
 * resuelven la página y la API (`rolEnProyecto`), y por eso la pantalla y el
 * servidor no pueden contar historias distintas.
 *
 * Lo que NO hace: conceder nada. Autorizar sigue ocurriendo en cada mutación,
 * con la cookie firmada. Y el `actorProfile` que el navegador todavía mande se
 * ignora: era una identidad declarada por quien pedía el permiso.
 */
async function miRol(body: Body, ctx: Ctx): Promise<NextResponse> {
  const slug = str(body.projectSlug, 60);
  if (!slug) return error('Falta projectSlug.', 400);
  if (!catalogoIncluye(slug)) return error('Ese proyecto no existe.', 404);

  const { data: proyecto } = await ctx.service
    .from('rr_hub_projects').select('id').eq('slug', slug).maybeSingle();
  if (!proyecto) return error('Ese proyecto no existe.', 404);

  // Un solo resolvedor para la página, la API y este diagnóstico. Sin sesión
  // devuelve `client_viewer` (solo lectura) y con sesión pero sin fila devuelve
  // `sin_rol`, que no está en `ROLE_KEYS` y no concede nada — igual que la API,
  // que responde 403 en ese caso.
  const veredicto = await rolEnProyecto(proyecto.id);
  return NextResponse.json({ role: veredicto.rol, via: veredicto.via });
}

/**
 * El roster de un proyecto: quién puede recibir una pieza.
 *
 * Va por el servidor, y no con el cliente de Supabase del navegador, por dos
 * razones que hicieron que la primera versión devolviera una lista vacía:
 *
 * 1. RLS: `rr_hub_access_read` solo deja leer si `user_id = auth.uid()`. Sin
 *    sesión no hay roster — que es lo correcto, es la lista de quién tiene
 *    acceso a cada proyecto — pero en modo abierto no hay `auth.uid()`.
 * 2. **No hay FK entre `rr_hub_access` y `rr_hub_profiles`.** La primera apunta
 *    a `auth.users(id)` y la segunda tiene su propio id. El join anidado
 *    `rr_hub_profiles!inner(...)` devolvía PGRST200, y PostgREST reporta eso como
 *    `data = null`: la interfaz pintaba "no hay nadie" sin decir que la consulta
 *    estaba rota.
 *
 * El cliente `service` salta RLS, que es justo lo que hace falta aquí: la lista
 * no es un secreto, es la misma información que ya está en la barra lateral y en
 * `/audit`. Lo que no se hace es devolver uuid sueltos que no hagan falta.
 */
async function roster(body: Body, ctx: Ctx): Promise<NextResponse> {
  const slug = str(body.projectSlug, 60);
  if (!slug) return error('Falta projectSlug.', 400);
  if (!catalogoIncluye(slug)) return error('Ese proyecto no existe.', 404);

  const { data: proyecto } = await ctx.service
    .from('rr_hub_projects').select('id').eq('slug', slug).maybeSingle();
  if (!proyecto) return error('Ese proyecto no existe.', 404);

  // Que la lista "no sea un secreto" no significa que cualquier sesión la pueda
  // leer. Esta acción salta el chequeo de ideaId porque no va sobre una pieza, y
  // usaba el service role (que ignora RLS) sin mirar quién pregunta. Con solo
  // tener sesión, cualquier cuenta de Supabase se llevaba los 18 correos del
  // equipo. Se cierra exigiendo que la persona sea del equipo de ESE proyecto.
  const veredicto = await rolEnProyecto(proyecto.id);
  if (!veredicto.puedeEscribir && veredicto.rol === 'sin_rol') {
    return error('Necesitas ser parte del equipo para ver la lista.', 403);
  }
  const { data: propio } = await ctx.service
    .from('rr_hub_access')
    .select('user_id')
    .eq('project_id', proyecto.id)
    .eq('user_id', ctx.userId ?? '')
    .maybeSingle();
  if (!propio) {
    return error('Necesitas ser parte del equipo para ver la lista.', 403);
  }

  const { data: accesos, error: accesoError } = await ctx.service
    .from('rr_hub_access')
    .select('user_id, role_in_project')
    .eq('project_id', proyecto.id);
  if (accesoError) return error(accesoError.message, 500);
  if (!accesos?.length) return NextResponse.json({ roster: [] });

  const { data: perfiles } = await ctx.service
    .from('rr_hub_profiles')
    .select('id, full_name, email')
    .in('id', accesos.map((fila: { user_id: string }) => fila.user_id));

  const porId = new Map((perfiles ?? []).map((p: any) => [p.id as string, p]));
  const lista = accesos
    .map((fila: any) => {
      const perfil = porId.get(fila.user_id as string);
      return {
        userId: fila.user_id as string,
        nombre: (perfil?.full_name as string) || (perfil?.email as string) || 'RR Aliados',
        rol: (fila.role_in_project as string) || 'sin_rol',
        email: (perfil?.email as string) ?? null,
      };
    })
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  return NextResponse.json({ roster: lista });
}

/**
 * Idea creation lives in its own function because it is the one action without
 * an existing idea to authorise against: the role comes from the project in the
 * body, looked up before anything is written.
 */
async function createIdea(body: Body, ctx: Ctx): Promise<NextResponse> {
  const { supabase, service, userId, email } = ctx;
  // Crear una pieza también exige sesión: el evento de creación lleva `actor_id`
  // y un `actor_label` verificable, y sin cookie no hay ninguno de los dos.
  if (!userId || !email) return unauthorized();
  const projectSlug = str(body.projectSlug, 60);
  if (!catalogoIncluye(projectSlug)) return error('Ese proyecto no existe.', 404);
  const { data: project } = await supabase
    .from('rr_hub_projects').select('id').eq('slug', projectSlug).maybeSingle();
  if (!project) return error('Ese proyecto no existe.', 404);

  // Mismo resolvedor que la página y la API (`rolParaProyecto` → `rolEnProyecto`).
  // Antes había tres caminos en cascada: la fila de acceso, la lista de super
  // admins y el perfil que el navegador declaraba en `actorProfile` — este
  // último era una identidad pedida por quien creaba la pieza.
  const creatorRole = await rolParaProyecto(ctx, project.id);
  if (!creatorRole) return unauthorized();

  const title = str(body.title, 160);
  if (title.length < 3) return error('El título necesita al menos 3 caracteres.', 400);
  const contentType = body.contentType === 'paid' ? 'paid' : 'organic';
  /**
   * Las referencias de una idea.
   *
   * MEDIDO 2026-10-04, Santiago: «deja solo una referencia por video». Antes esto
   * aceptaba hasta 10 y las ideas guardaban varias. Lo que se ve en produccion:
   * cuatro ideas con dos referencias, y en dos de ellas la segunda era un anuncio
   * de Facebook Ads Library que no se puede embeber — sale un marco vacío— así
   * que la ficha cargaba dos iframes para mostrar medio negro.
   *
   * Ahora se guarda UNA: la primera que sea de un origen embebible. Si solo
   * llega una no embebible (Facebook Ads Library, que no tiene endpoint público
   * que lo sirva), esa se conserva, porque es la única que alguien eligió y
   * borrarla dejaría la idea sin referencia del todo.
   *
   * Lo que se borra queda en `rr_hub_respaldo_borrado` con el código y el título
   * de la idea, así que recuperar una referencia es una consulta, no una
   * reconstrucción.
   */
  const EMBEBIBLES = [
    /instagram\.com\/reel\//i,
    /instagram\.com\/tv\//i,
    /instagram\.com\//i,
    /youtube\.com|youtu\.be/i,
    /tiktok\.com/i,
    /drive\.google\.com/i,
  ];
  const pedidas = Array.isArray(body.referenceUrls)
    ? body.referenceUrls.map((value) => str(value, 300)).filter((value) => /^https?:\/\//.test(value)).slice(0, 10)
    : [];
  // Una sola referencia: la primera embebible, o la primera que haya llegado si
  // ninguna lo es. `||` y no `??` porque `undefined` es lo que devuelve `find`
  // cuando no encuentra nada.
  const referencia = pedidas.find((u) => EMBEBIBLES.some((rx) => rx.test(u))) || pedidas[0];
  const references = referencia ? [referencia] : [];

  // REGLA DURA 2026-10-06 (Santiago): toda idea DEBE tener al menos una
  // referencia con URL funcional. Sin referencia no se crea la idea.
  if (!referencia) {
    return error(
      'Toda idea necesita al menos un link de referencia (Instagram, TikTok, YouTube, Google Drive o cualquier URL pública). Sin referencia no se crea la idea.',
      400,
    );
  }

  /**
   * El anuncio de la biblioteca, si se eligió uno al crear la pieza.
   *
   * Se guarda el PUNTERO, no el copy del anuncio, y se comprueba que el id sea
   * de ESTE proyecto. Sin esa comprobación, cualquiera podría mandar el id de un
   * anuncio de otro proyecto y colgarlo de una idea suya; y sin guardarlo, la
   * biblioteca no sirve de nada: la idea quedaría con el texto copiado y
   * desincronizado el día que el anuncio se corrija.
   *
   * Un id que no existe, o que es de otro proyecto, NO es un error: la idea se
   * crea igual, sin puntero. Fallar aquí dejaría al equipo sin poder crear
   * piezas por un catálogo que alguien está limpiando por debajo.
   */
  let adId: string | null = null;
  const adPedido = str(body.adId, 64);
  if (adPedido) {
    const { data: anuncio } = await service
      .from('rr_hub_ad_library')
      .select('id, project_id, external_url')
      .eq('id', adPedido)
      .maybeSingle();
    if (anuncio && anuncio.project_id === project.id) {
      adId = anuncio.id as string;
      // Si la pieza viene sin referencia pero con anuncio, la referencia del
      // anuncio ES la referencia: es justo lo que el selector vino a buscar.
      if (!references.length && anuncio.external_url) references.push(String(anuncio.external_url));
    }
  }

  // The code is assigned here, not by the browser, for the same reason as in
  // /api/ideas: a max+1 read in two places at once hands out the same number
  // twice, and the browser is not the only writer.
  const prefix = contentType === 'organic' ? 'O' : 'P';
  // EL ORIGEN NO LO DECLARA EL NAVEGADOR (Santiago, 2026-09-30).
  //
  // Antes era `body.origen === 'asistente' ? 'asistente' : 'manual'`: el cliente
  // mandaba el valor y el servidor se lo creia. Eso queria decir que cualquier
  // persona con sesion podia declarar sus propias ideas como montadas por Hermes,
  // que es justo la distincion que sirve para separar lo revisado de lo que
  // nadie ha mirado. Una insignia que se puede poner a mano no es una insignia.
  //
  // Ahora el servidor decide, y solo por una via: una CABEZA de la API, que es
  // lo que usa el generador. El formulario manual no manda ninguna, asi que
  // sale 'manual' siempre. No es un parametro que se pueda falsear, es una
  // ausencia: el navegador no tiene forma de pedir 'asistente'.
  //
  // Por que una cabecera y no un flag del cuerpo: porque el cuerpo lo controla
  // quien llama, y la cabecera tambien, pero al menos la cabecera se ve en los
  // logs del servidor y no viaja en el JSON que se puede replicar desde otro
  // script. No es criptografia: es que para mentir haya que estar en el servidor.
  const declarado = str(ctx.cabeceras.get(CABEZA_ORIGEN), 20);
  const origen = declarado === 'asistente' ? 'asistente' : 'manual';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const { data: codes } = await service
      .from('rr_hub_ideas').select('code')
      .eq('project_id', project.id).eq('content_type', contentType);
    const next = (codes ?? []).reduce<number>(
      (max, row) => Math.max(max, Number(String((row as { code?: string | null }).code ?? '').replace(/^\D+/, '')) || 0), 0) + 1;

    const { data: idea, error: insertError } = await service.from('rr_hub_ideas').insert({
      project_id: project.id, code: `${prefix}${next}`, title,
      description: str(body.description, 2000) || 'Sin descripción aún.',
      objective: str(body.objective, 500),
      content_type: contentType,
      category: str(body.category, 80) || 'Sin categoría',
      origen,
      // MEDIDO 2026-10-04, Santiago: «que apenas se suba una idea, se abra la
      // votación directa. Que sea como el primer estado posible, que ya no haya
      // un estado anterior sino ese sea el primero». Nace en `voting`, no en
      // `draft`: una idea nueva no espera a que alguien la mueva a mano para que
      // alguien opine sobre ella.
      status: 'voting', priority: 'normal',
      camera_brief: str(body.cameraBrief, 4000),
      talent_brief: str(body.talentBrief, 4000),
      edit_brief: str(body.editBrief, 4000),
      script_content: str(body.script, 60_000),
      reference_urls: references,
      ad_id: adId,
    }).select('id').single();

    if (!insertError && idea) {
      await service.from('rr_hub_events').insert({
        idea_id: idea.id, to_status: 'voting',
        comment: 'Idea creada y abierta a votación en el mismo momento: no hay un estado previo que nadie mire.',
        actor_id: userId,
        actor_label: `${email} · ${ROLE_LABEL[creatorRole]}`,
      });
      return NextResponse.json({ success: true, id: idea.id });
    }
    // 23505 = unique violation: another writer took this code, recompute.
    if (insertError?.code !== '23505') return error(insertError?.message ?? 'No se pudo crear la idea.', 500);
  }
  return error('No se pudo asignar un código libre tras varios intentos.', 409);
}
