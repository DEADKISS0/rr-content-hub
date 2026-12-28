import type { SupabaseClient } from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { catalogoIncluye } from '@/lib/config';
import { DEMO_MODE } from '@/lib/demo-mode';
import { firmaDeImagen } from '@/lib/firma-imagen';
import { PUEDE_EDITAR } from '@/lib/flow';
import {
  decodificarEntregaBase64,
  entregarVersionFinal,
  eventoRegistrable,
  leerEventosMaterial,
  payloadDeEvento,
  registrarEventoDemo,
  validarCuentaGoogle,
  validarMetaMaterial,
  type EntradaEvento,
} from '@/lib/material-server';
import { rolEnProyecto } from '@/lib/project-guard';
import { quienEs } from '@/lib/quien-es';
import { createServiceClient } from '@/lib/supabase/service';

export const dynamic = 'force-dynamic';

/**
 * Material del hub: registro, entrega y auditoría.
 *
 * Las tres rutas que llama `MaterialPanel` viven aquí. La autoridad es la
 * cookie firmada (`quienEs`) y el rol canónico del proyecto (`rolEnProyecto` +
 * `PUEDE_EDITAR`): sin sesión no se escribe ni se lee la auditoría, y el
 * cliente de la sesión es el único cliente al que se puede registrar o
 * entregar. Ningún campo del cuerpo (persona, cliente, rol o token de Google)
 * concede acceso.
 *
 * La auditoría reusa `rr_hub_audit_log` con `payloadDeEvento`: `tabla` vale
 * `rr_hub_material` y el evento (`subida`, `registro`, `entrega`) va dentro de
 * `despues`. El token de Drive y los bytes no se guardan ni se registran.
 */

const SIN_SESION = 'Entra con el código de tu cliente para usar el material.';
const SIN_ACCESO = 'No se pudo comprobar tu acceso a esa operacion.';

function error(mensaje: string, estado = 400) {
  return NextResponse.json({ error: mensaje }, { status: estado });
}

type Sesion = { email: string; nombre: string; proyecto: string };

type Autorizacion =
  | { ok: true; sesion: Sesion; service: SupabaseClient }
  | { ok: false; respuesta: NextResponse };

/** Exige cookie firmada, proyecto del catálogo y rol de edición canónico. */
async function autorizarMaterial(): Promise<Autorizacion> {
  const sesion = await quienEs();
  if (!sesion) return { ok: false, respuesta: error(SIN_SESION, 401) };
  if (!catalogoIncluye(sesion.proyecto)) {
    return { ok: false, respuesta: error('Ese proyecto no existe.', 404) };
  }

  const service = await createServiceClient();
  if (!service) {
    return { ok: false, respuesta: error('El servidor no tiene la configuración de Supabase.', 500) };
  }

  const { data: proyecto, error: errorProyecto } = await service
    .from('rr_hub_projects')
    .select('id')
    .eq('slug', sesion.proyecto)
    .maybeSingle();
  if (errorProyecto) {
    return { ok: false, respuesta: error(SIN_ACCESO, 500) };
  }
  const proyectoId = typeof proyecto?.id === 'string' ? proyecto.id : '';
  if (!proyectoId) {
    return { ok: false, respuesta: error(SIN_ACCESO, 403) };
  }

  const veredicto = await rolEnProyecto(proyectoId);
  if (!(PUEDE_EDITAR as readonly string[]).includes(veredicto.rol)) {
    return {
      ok: false,
      respuesta: error('Tu rol no puede trabajar con el material. Pídeselo a quien edite la pieza.', 403),
    };
  }

  return {
    ok: true,
    sesion: { email: sesion.email, nombre: sesion.nombre, proyecto: sesion.proyecto },
    service,
  };
}

function actorDeSesion(sesion: Sesion): string {
  const nombre = sesion.nombre.trim().slice(0, 120);
  const correo = sesion.email.trim().slice(0, 200);
  return correo ? `${nombre} (${correo})` : nombre;
}

function cuentaGoogleDeCuerpo(cuerpo: Record<string, unknown>): unknown {
  if (cuerpo.cuentaGoogle !== undefined && cuerpo.cuentaGoogle !== null) return cuerpo.cuentaGoogle;
  const material = cuerpo.material;
  if (material && typeof material === 'object' && !Array.isArray(material)) {
    return (material as Record<string, unknown>).cuentaGoogle;
  }
  return undefined;
}

/** Escribe el evento en `rr_hub_audit_log`; en demo va a la memoria del módulo. */
async function registrarEvento(
  entrada: EntradaEvento,
  service: SupabaseClient | null,
): Promise<boolean> {
  if (DEMO_MODE) {
    registrarEventoDemo(entrada);
    return true;
  }
  if (!service) return false;
  const { error: fallo } = await service
    .from('rr_hub_audit_log')
    .insert(payloadDeEvento(entrada) as never);
  return !fallo;
}

function clienteDeConsulta(request: NextRequest): string | null {
  const valor = request.nextUrl.searchParams.get('cliente');
  if (!valor) return null;
  const limpio = valor.trim();
  if (!limpio || limpio.length > 80) return null;
  return limpio;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ accion: string }> },
) {
  const { accion } = await params;
  if (accion !== 'registrar' && accion !== 'entregar') {
    return error('Acción de material desconocida.', 404);
  }

  const auth = await autorizarMaterial();
  if (!auth.ok) return auth.respuesta;

  let cuerpo: Record<string, unknown>;
  try {
    const crudo = await request.json();
    if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) {
      return error('Cuerpo JSON inválido.', 400);
    }
    cuerpo = crudo as Record<string, unknown>;
  } catch {
    return error('Cuerpo JSON inválido.', 400);
  }

  if (accion === 'registrar') {
    const evento = eventoRegistrable(cuerpo.evento);
    if (!evento) return error('El evento debe ser "subida" o "registro".', 400);

    const metaResultado = validarMetaMaterial(cuerpo.material, auth.sesion.proyecto);
    if (!metaResultado.ok) return error(metaResultado.error, metaResultado.status);
    const meta = metaResultado.meta;

    const cuentaResultado = validarCuentaGoogle(cuentaGoogleDeCuerpo(cuerpo));
    if (!cuentaResultado.ok) return error(cuentaResultado.error, 400);

    const registrado = await registrarEvento(
      {
        evento,
        materialId: meta.id,
        nombre: meta.nombre,
        cliente: meta.cliente,
        persona: actorDeSesion(auth.sesion),
        cuentaGoogle: cuentaResultado.valor,
        detalle: meta.detalle,
      },
      auth.service,
    );
    if (!registrado) {
      return error('No se pudo registrar la acción en la auditoría. Avisa a Dirección.', 500);
    }
    return NextResponse.json({ ok: true, id: meta.id, evento });
  }

  const metaResultado = validarMetaMaterial(cuerpo.material, auth.sesion.proyecto, {
    requiereMime: true,
  });
  if (!metaResultado.ok) return error(metaResultado.error, metaResultado.status);
  const meta = metaResultado.meta;
  const mimeType = meta.mimeType ?? '';

  const cuentaResultado = validarCuentaGoogle(cuentaGoogleDeCuerpo(cuerpo));
  if (!cuentaResultado.ok) return error(cuentaResultado.error, 400);

  const decodificado = decodificarEntregaBase64(cuerpo.bytes);
  if (!decodificado.ok) return error(decodificado.error, decodificado.status);

  if (!firmaDeImagen(decodificado.bytes, mimeType)) {
    return error('Eso no es una imagen, aunque se le diga que lo es.', 400);
  }

  const resultado = await entregarVersionFinal({
    cliente: meta.cliente,
    materialId: meta.id,
    nombre: meta.nombre,
    mimeType,
    bytes: decodificado.bytes,
  });
  if (!resultado.ok) {
    return error(resultado.error ?? 'No se pudo entregar la versión final.', 500);
  }

  // La auditoría de entrega se escribe solo después de que el almacenamiento
  // privado aceptó los bytes y devolvió el enlace firmado.
  const registrado = await registrarEvento(
    {
      evento: 'entrega',
      materialId: meta.id,
      nombre: meta.nombre,
      cliente: meta.cliente,
      persona: actorDeSesion(auth.sesion),
      cuentaGoogle: cuentaResultado.valor,
      detalle: `Enlace firmado por ${resultado.minutos} minutos`,
    },
    auth.service,
  );
  if (!registrado) {
    return error('No se pudo registrar la entrega en la auditoría. Avisa a Dirección.', 500);
  }

  return NextResponse.json({
    ok: true,
    ruta: resultado.ruta,
    enlace: resultado.enlace,
    vence: resultado.vence,
    minutos: resultado.minutos,
    demo: resultado.demo ?? false,
  });
}

/** El registro de auditoría: quién subió, quién registró y quién entregó. */
export async function GET(request: NextRequest) {
  // En modo demo no hay datos reales: solo se devuelve la memoria de ejemplo.
  if (DEMO_MODE) {
    const eventos = await leerEventosMaterial(clienteDeConsulta(request));
    return NextResponse.json({ eventos }, { headers: { 'Cache-Control': 'no-store' } });
  }

  const auth = await autorizarMaterial();
  if (!auth.ok) return auth.respuesta;

  // Todos los editores ven todo el material, de todos los clientes: no se
  // filtra por el proyecto de la sesión salvo que la consulta lo pida.
  const eventos = await leerEventosMaterial(clienteDeConsulta(request));
  return NextResponse.json({ eventos }, { headers: { 'Cache-Control': 'no-store' } });
}
