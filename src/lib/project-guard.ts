// `server-only` on purpose: a guard that leaks into the browser is not a guard.
import 'server-only';
import { createClient } from '@/lib/supabase/server';
import { createServiceClient } from '@/lib/supabase/service';
import { quienEs } from '@/lib/quien-es';
import { PUEDE_EDITAR, type RoleKey } from '@/lib/flow';
import { esSuperAdmin } from '@/lib/config';

/**
 * Roles que pueden crear y mover piezas. `client_viewer` no está.
 *
 * `creative` estaba aquí, pero NINGÚN rol real se llama así: la columna
 * `rr_hub_access.role_in_project` guarda `creator` (3 filas) — medido el
 * 2026-09-27. Con el typo, un creativo con el rol correcto caía en `sin_rol` y
 * no podía escribir nada. Los nombres tienen que ser los de `flow.ts`
 * (`ROLE_KEYS`), no otros parecidos: ese archivo es la autoridad, y
 * `project-guard.test.ts` falla si se desincronizan.
 */
/**
 * Los permisos viven en UN archivo, y en el mismo sitio para los dos lados.
 *
 * Antes había dos listas que se desincronizaron: la del guard (lo que la
 * interfaz muestra) y la de la API (lo que el servidor acepta). Con mi cambio
 * quedaron cuatro, y el síntoma fue justo el que el repo ya había pagado dos
 * veces: el botón visible que al pulsarlo responde 403. Un `publisher` veía
 * "GUARDAR" y no podía; un `model` podía editar y no le salía nada.
 *
 * La regla: quien decide qué puede hacer un rol es `PUEDE_*` en `flow.ts`, y
 * tanto el guard como la API leen de ahí. Si hay que cambiar un permiso, se
 * cambia en un sitio y los dos lados cuentan la misma historia.
 */
export const PUEDE_ESCRIBIR: readonly RoleKey[] = PUEDE_EDITAR;
/** Aprobar no es lo mismo que crear: quien aprueba no reescribe la pieza. */
const PUEDE_APROBAR: readonly RoleKey[] = ['owner', 'client_approver'];

export type RolProyecto =
  | 'owner' | 'creator' | 'editor' | 'client_approver'
  | 'client_viewer' | 'camera' | 'model' | 'publisher' | 'media_buyer' | 'sin_rol';

export type VeredictoProyecto = {
  rol: RolProyecto;
  email: string | null;
  puedeEscribir: boolean;
  puedeAprobar: boolean;
  via: 'session' | 'sin-sesion' | 'sin-tabla';
};

/**
 * El rol de esta persona en ESTE proyecto.
 *
 * Por qué existía el `role="owner"` hardcodeado en el layout: nadie lo había
 * cableado. El resultado era que un `client_viewer` veía el mismo botón de
 * crear que la dirección y, al pulsarlo, recibía un 401 — la interfaz prometía
 * algo que el servidor no iba a dejar hacer. Aquí se resuelve en el servidor,
 * que es el único sitio donde la respuesta es de fiar.
 */
export async function rolEnProyecto(projectId: string): Promise<VeredictoProyecto> {
  // Con la clave del servidor, no con la `anon`. Sin sesión de Supabase el RLS
  // no tiene contra qué comparar `auth.uid()`, y la consulta del rol volvía
  // vacía para todo el mundo: la puerta abría y el tablero salía en solo
  // lectura, sin error visible. Aquí la identidad la trae la cookie firmada, que
  // se resuelve arriba; lo que la base hace es devolver la fila.
  const supabase = (await createServiceClient()) ?? (await createClient());

  // La puerta es un código por cliente (2026-09-28), así que la identidad viene
  // de la cookie firmada del hub y no de `supabase.auth.getUser()`. El correo es
  // la llave: con la sesión se buscaba por `auth.uid()`, y ese id ya no existe
  // como identidad, aunque siga siendo la PK de `rr_hub_profiles`.
  const sesion = await quienEs();
  const email = sesion?.email ?? null;

  if (!supabase) {
    // Sin cliente Supabase no hay fila de rol que consultar — pero la lista de
    // emergencia es CONFIGURACIÓN (`SUPER_ADMIN_EMAILS`), no datos: resolverla
    // no depende de la tabla. NX-1030 paso 2: sin esta rama, en modo demo (y en
    // cualquier despliegue sin Supabase) hasta el dueño caía en `sin_rol` y el
    // plan quedaba en solo lectura, con lo que los recorridos de edición,
    // autoguardado y 409 eran inalcanzables en E2E. El resto sigue en `sin_rol`
    // (solo lectura): sin tabla no se concede nada por cookies.
    if (email && esSuperAdmin(email)) {
      return { rol: 'owner', email, puedeEscribir: true, puedeAprobar: true, via: 'session' };
    }
    return { rol: 'sin_rol', email, puedeEscribir: false, puedeAprobar: false, via: 'sin-tabla' };
  }

  // Sin sesión. La API exige la cookie firmada para CUALQUIER mutación, así que
  // la pantalla tiene que contar lo mismo: `client_viewer` es un rol real de
  // `rr_hub_access` (hay 22 filas con ese valor y está en el CHECK de la
  // columna) y es de solo lectura. Antes aquí se devolvía `owner` para que la
  // interfaz ofreciera lo que el servidor aceptaba en modo abierto; ese modo se
  // fue, y un rol que promete escritura sin sesión solo produce botones que
  // responden 403.
  //
  // Nunca devolver `sin_rol`: no existe en `flow.ts` (`ROLE_KEYS`), así que
  // `allowedTransitions` la degradaría igual a lectura, y el perfil lo mostraría
  // como un rol roto en vez de como lo que es — nadie dentro.
  if (!email) {
    // Misma regla que la API (`resolverRol`): sin sesión no hay rol propio, y sin
    // rol propio no hay escritura.
    return { rol: 'client_viewer', email: null, puedeEscribir: false, puedeAprobar: false, via: 'sin-sesion' };
  }

  // La lista de emergencia: mientras la tabla esté incompleta, el equipo
  // directive conserva el acceso. No reemplaza la tabla; solo la red de seguridad.
  if (esSuperAdmin(email)) {
    return { rol: 'owner', email, puedeEscribir: true, puedeAprobar: true, via: 'session' };
  }

  // El rol se pregunta a la base, en UNA llamada: `rr_hub_role_for`.
  //
  // Antes se cruzaba aquí, en memoria, con dos consultas planas —todas las filas
  // de `rr_hub_access` del proyecto y TODOS los correos de `rr_hub_profiles`— y
  // el precio era mandar la plantilla entera de correos del equipo al servidor
  // en cada render, para contestar por una sola persona.
  //
  // Por qué nunca fue un embed: `rr_hub_access.user_id` tiene su FK a
  // `auth.users`, y `rr_hub_profiles.id` es su propia PK. **Entre las dos tablas
  // no hay ninguna llave foránea** (medido el 2026-09-29 en `pg_constraint`:
  // solo existe `rr_hub_access_user_id_fkey → users`). PostgREST responde
  // `400 PGRST200` con `data: null` y el error pasa desapercibido si solo se lee
  // `data?.role_in_project`: así cayó TODO el equipo en `sin_rol` durante un día
  // entero, con los botones escondidos mientras el servidor sí aceptaba la
  // transición. La RPC hace ese mismo cruce dentro de Postgres, con `security
  // definer`, y devuelve un texto: el rol, o NULL si no hay fila.
  //
  // Recibe `projectId` y no el slug a propósito: es lo que el llamador ya tiene
  // —los cuatro llamadores pasan `project.id`— y traducir id→slug sería una
  // lectura más, justo lo que este cambio viene a quitar.
  //
  // Aquí NO se mira el error, igual que antes de este cambio: el guard nunca
  // lanza. Si la lectura falla, `rolDeLaBase` es null y se cae a `sin_rol`, que
  // no existe en `ROLE_KEYS` y por lo tanto no concede nada. Un fallo de lectura
  // no puede traducirse en más permisos — y la API traduce `sin_rol` a `null`,
  // que es el mismo 403 de quien no entró.
  const { data: rolDeLaBase } = await supabase.rpc('rr_hub_role_for', {
    p_email: email,
    p_project_id: projectId,
  });

  const rol = (rolDeLaBase as RolProyecto | null) ?? 'sin_rol';
  // `sin_rol` es lo que devuelve el guard cuando la fila no trae un rol válido.
  // No es un rol de `ROLE_KEYS`, así que ni `includes` ni el `Set` lo aceptan;
  // se resuelve comprobando los roles reales. No hay que "arreglar" el rol:
  // nadie está en el equipo si su fila no dice un rol que existe.
  const esRolReal = (valor: RolProyecto): valor is RoleKey =>
    (PUEDE_EDITAR as readonly string[]).includes(valor);
  return {
    rol,
    email,
    puedeEscribir: esRolReal(rol) && PUEDE_EDITAR.includes(rol),
    puedeAprobar: esRolReal(rol) && PUEDE_APROBAR.includes(rol),
    via: 'session',
  };
}
