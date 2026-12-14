import { catalogoIncluye, esSuperAdmin } from '@/lib/config';
import { crearSesion } from '@/lib/hub-session';

/**
 * De «elegí un perfil» a «tengo la cookie firmada que la API exige».
 *
 * MEDIDO 2026-10-04 (pedido del humano, L6): el perfil del equipo se elige en un
 * desplegable y se guarda en `localStorage`, pero la autoridad del servidor es
 * la cookie firmada de `hub-session.ts`. Nadie las unía, así que elegir «ANDRÉS
 * SANTIAGO ROSAS RIOS» dejaba el hub en el mismo sitio que no elegir a nadie:
 * «No se pudo comprobar tu acceso a esa operacion.» y ni votar ni crear pieza.
 *
 * La restricción que se quita es esa sesión huérfana, NO la autoridad: esta
 * regla no acepta un correo escrito por el navegador como identidad. El correo
 * del cuerpo es la LLAVE con la que se busca la fila; el correo, el nombre y el
 * proyecto que se firman salen de `rr_hub_profiles` y `rr_hub_projects`.
 *
 * Por qué una función con las lecturas inyectadas y no el handler entero: la
 * regla —quién abre sesión y con qué datos— tiene que poder probarse sin base de
 * datos ni red. El handler de `/api/perfil-sesion` se queda con lo que no es
 * regla: rate limit, cliente de Supabase y los atributos de la cookie.
 *
 * Un correo no verificable responde UN solo texto, el mismo para inexistente,
 * inactivo y cliente. Distinguirlos convertiría esta ruta en un buscador de
 * quién existe en la base.
 */
export const MENSAJE_SIN_PERFIL = 'No pudimos comprobar ese perfil con el equipo.';

/** Proyecto que no existe o no está en el catálogo: el mismo texto para los dos. */
export const MENSAJE_PROYECTO_INEXISTENTE = 'Ese cliente no existe.';

/** Las columnas de `rr_hub_profiles` que deciden. Nada más. */
export type FilaDePerfil = {
  email: string | null;
  full_name: string | null;
  is_active: boolean | null;
  is_team_member: boolean | null;
};

/** Las dos lecturas que hacen falta, inyectadas para poder probar la regla. */
export type Consultas = {
  /** La fila de `rr_hub_profiles` de ese correo (ya normalizado), o null. */
  buscarPerfil: (email: string) => Promise<FilaDePerfil | null>;
  /** El slug REAL de `rr_hub_projects`, o null si ese proyecto no existe. */
  buscarProyecto: (slug: string) => Promise<string | null>;
};

/**
 * Una sesión verificada, ya firmada y lista para la cookie.
 *
 * Se firma aquí, y no en la ruta, para que lo que se prueba sea la cookie de
 * verdad: el valor que se pone en `Set-Cookie` sale de los datos de la base.
 */
export type SesionDePerfil = {
  email: string;
  nombre: string;
  proyecto: string;
  /** El valor firmado de la cookie (`carga.firma`, igual que `/api/entrar`). */
  valor: string;
  /** La vigencia, en segundos: la misma que la puerta. */
  maxAge: number;
};

export type ResultadoSesion =
  | { ok: true; sesion: SesionDePerfil }
  | { ok: false; status: number; error: string };

const normalizar = (valor: unknown): string => String(valor ?? '').trim().toLowerCase();

/**
 * ¿Este pedido abre una sesión, y con qué identidad?
 *
 * El orden importa: primero la forma y el catálogo (barato y sin filtrar nada de
 * la base), después la fila. Un correo mal escrito no llega a consultar.
 */
export async function sesionDePerfilPedido(
  pedido: { email?: unknown; proyecto?: unknown },
  consultas: Consultas,
): Promise<ResultadoSesion> {
  const emailPedido = normalizar(pedido.email);
  const proyectoPedido = normalizar(pedido.proyecto);

  if (!proyectoPedido || !catalogoIncluye(proyectoPedido)) {
    return { ok: false, status: 400, error: MENSAJE_PROYECTO_INEXISTENTE };
  }

  // Sin `@` no es un correo: se responde lo mismo que a un correo desconocido en
  // vez de un 400 distinto, que ya diría «esto existía y lo escribiste mal».
  if (!emailPedido.includes('@')) {
    return { ok: false, status: 403, error: MENSAJE_SIN_PERFIL };
  }

  const slug = await consultas.buscarProyecto(proyectoPedido);
  if (!slug) return { ok: false, status: 400, error: MENSAJE_PROYECTO_INEXISTENTE };

  const fila = await consultas.buscarPerfil(emailPedido);
  if (!fila) return { ok: false, status: 403, error: MENSAJE_SIN_PERFIL };

  // La identidad que se firma es la de la fila. Una fila sin correo no
  // identifica a nadie, así que no abre nada.
  const email = normalizar(fila.email);
  if (!email) return { ok: false, status: 403, error: MENSAJE_SIN_PERFIL };

  // Activo SIEMPRE, también para un super-admin: la lista de emergencia da el
  // techo de permisos, no resucita una fila desactivada.
  if (fila.is_active !== true) return { ok: false, status: 403, error: MENSAJE_SIN_PERFIL };

  // Del equipo, o super-admin por configuración (`esSuperAdmin`, la misma lista
  // que ya usan el guard y el admin). Un cliente no entra por aquí: su vía es el
  // código de su cliente, y votar como cliente lo decide `rr_hub_access`.
  if (fila.is_team_member !== true && !esSuperAdmin(email)) {
    return { ok: false, status: 403, error: MENSAJE_SIN_PERFIL };
  }

  const nombre = String(fila.full_name ?? '').trim() || email;
  // La MISMA función que usa `/api/entrar`: si la firma o la vigencia cambian,
  // cambian para las dos puertas a la vez.
  const { valor, maxAge } = crearSesion({ nombre, email, proyecto: slug });
  return { ok: true, sesion: { email, nombre, proyecto: slug, valor, maxAge } };
}
