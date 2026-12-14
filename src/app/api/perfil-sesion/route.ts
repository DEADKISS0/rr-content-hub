import { NextResponse } from 'next/server';

import { NOMBRE_COOKIE } from '@/lib/hub-session';
import {
  MENSAJE_SIN_PERFIL,
  sesionDePerfilPedido,
  type Consultas,
  type FilaDePerfil,
} from '@/lib/perfil-sesion';
import { ipDePeticion, RESPUESTA_LIMITE } from '@/lib/rate-limit';
import { createServiceClient } from '@/lib/supabase/service';
import { checkDbLimit, recordDbFailure, recordDbSuccess, retryAfterDb } from '../_lib/rate-limit-db';

export const dynamic = 'force-dynamic';

/**
 * POST /api/perfil-sesion — «soy esta persona del equipo, ábreme la sesión».
 *
 * MEDIDO 2026-10-04 (pedido del humano): el perfil del equipo se elige en un
 * desplegable y vive en `localStorage`, mientras la API exige la cookie firmada.
 * Nadie las unía, así que votar y crear pieza respondían 403 para todo el equipo
 * aunque el perfil existiera y estuviera activo en `rr_hub_profiles`.
 *
 * Lo que esta ruta NO hace:
 *
 * - No acepta el correo del cuerpo como identidad. El cuerpo dice QUIÉN DICE
 *   SER; la base dice quién ES, y lo que se firma es la fila: su correo, su
 *   nombre y el slug real del proyecto.
 * - No concede permisos. La cookie solo dice quién llamó. Escribir, aprobar o
 *   mover una pieza lo sigue decidiendo `rr_hub_access` en el guard de cada
 *   mutación, como antes.
 * - No acepta correos arbitrarios: la fila tiene que existir, estar activa y ser
 *   del equipo (o super-admin).
 *
 * La regla vive en `lib/perfil-sesion.ts` para poder probarse sin base de datos.
 * Aquí queda el transporte: rate limit por IP —la misma tabla y el mismo
 * criterio que `/api/entrar`— y los atributos de cookie, idénticos a los de la
 * puerta.
 */
export async function POST(request: Request) {
  // La IP del ÚLTIMO hop, igual que en `/api/entrar`: la primera entrada de
  // `x-forwarded-for` la pone quien llama y con ella el límite se reseteaba solo.
  const origen = ipDePeticion(request.headers);
  const path = '/api/perfil-sesion';

  const permitido = await checkDbLimit(origen, path);
  if (!permitido) {
    const espera = await retryAfterDb(origen, path);
    const bloqueada = NextResponse.json(RESPUESTA_LIMITE.cuerpo, { status: RESPUESTA_LIMITE.status });
    bloqueada.headers.set('Retry-After', String(espera));
    console.warn(`[perfil-sesion] ${origen} bloqueado por rate limit`);
    return bloqueada;
  }

  let cuerpo: { email?: unknown; proyecto?: unknown };
  try {
    const crudo = (await request.json()) as unknown;
    // `null`, un número o una lista no traen ni correo ni proyecto: la regla los
    // rechaza con el mismo error que un correo desconocido, sin lanzar.
    cuerpo = crudo && typeof crudo === 'object' ? (crudo as { email?: unknown; proyecto?: unknown }) : {};
  } catch {
    await recordDbFailure(origen, path);
    return NextResponse.json({ error: MENSAJE_SIN_PERFIL }, { status: 403 });
  }

  const service = await createServiceClient();
  if (!service) {
    return NextResponse.json({ error: 'El sistema de acceso no está configurado.' }, { status: 500 });
  }

  const consultas: Consultas = {
    buscarPerfil: async (email) => {
      const { data, error } = await service
        .from('rr_hub_profiles')
        .select('email, full_name, is_active, is_team_member')
        .ilike('email', email)
        .maybeSingle();
      // Un fallo de lectura NO se convierte en un perfil: sin fila no hay
      // identidad, y la regla responde el error genérico.
      if (error) {
        console.error('[perfil-sesion] no se pudo leer el perfil:', error.message);
        return null;
      }
      return (data as FilaDePerfil | null) ?? null;
    },
    buscarProyecto: async (slug) => {
      // El slug que se firma es el de la base, no el del cuerpo: si algún día
      // cambia la grafía de un cliente, la cookie no queda apuntando a un slug
      // que ya nadie resuelve.
      const { data, error } = await service
        .from('rr_hub_projects')
        .select('slug')
        .eq('slug', slug)
        .maybeSingle();
      if (error) {
        console.error('[perfil-sesion] no se pudo leer el proyecto:', error.message);
        return null;
      }
      return (data?.slug as string | undefined) ?? null;
    },
  };

  const resultado = await sesionDePerfilPedido(cuerpo, consultas);
  if (!resultado.ok) {
    await recordDbFailure(origen, path);
    return NextResponse.json({ error: resultado.error }, { status: resultado.status });
  }

  await recordDbSuccess(origen, path);

  const respuesta = NextResponse.json({ ok: true, nombre: resultado.sesion.nombre });
  // Los MISMOS atributos que `/api/entrar`: `httpOnly` (el navegador no puede
  // leerla ni escribirla), `lax`, `secure` solo en producción y `path: '/'`.
  respuesta.cookies.set(NOMBRE_COOKIE, resultado.sesion.valor, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: resultado.sesion.maxAge,
  });
  return respuesta;
}
