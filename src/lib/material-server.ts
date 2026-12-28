import 'server-only';
import { createServiceClient } from '@/lib/supabase/service';
import { DEMO_MODE } from '@/lib/demo-mode';
import { TIPOS_DE_IMAGEN } from '@/lib/firma-imagen';
import {
  BUCKET_MATERIAL,
  TAMANO_MAX_ENTREGA,
  rutaDeEntrega,
  type EventoMaterial,
  type EventoMaterialFila,
} from '@/lib/material';
import { filaDeEvento } from '@/lib/material';

/**
 * El registro de material: quién sube, quién registra y quién entrega.
 *
 * DÓNDE VIVE
 *
 * En `rr_hub_audit_log`, la tabla de auditoría que ya tiene el hub (migración
 * `20261006_hub_audit_log.sql`). Se reusa a propósito:
 *
 *   - No se crea ninguna tabla nueva. Este encargo no puede tocar la base de
 *     producción, así que una migración nueva would quedar sin aplicar y el
 *     módulo se vería vacío sin avisar. Con una tabla que YA está en producción
 *     el registro funciona el primer día.
 *   - La tabla tiene `grant select, insert on rr_hub_audit_log to service_role`,
 *     que es justo lo que hace falta: escribir y leer.
 *   - `rr_hub_audit_log` es genérica a propósito (`tabla`, `op`, `row_id`,
 *     `antes`, `despues`). Aquí `tabla` vale `rr_hub_material` y el evento
 *     concreto (`subida`, `registro`, `entrega`) va dentro de `despues`.
 *
 * Lo que NO se hace: tocar `rr_hub_assets`. Esa tabla exige `idea_id` (una
 * pieza del tablero) y este módulo trabaja con material que no siempre
 * pertenece a una pieza. Un material sin pieza se guardaría en la tabla de
 * assets con un id inventado, que es mentir sobre de dónde salió el archivo.
 *
 * ENTREGA
 *
 * La versión final se copia al bucket `rr-content-assets`, que es PRIVADO
 * (`public = false`), y se devuelve un enlace firmado que vence. El enlace
 * firmado es la única forma de verlo: sin él, el objeto no se abre. Y como el
 * bucket es privado y solo admite imágenes de hasta 50 MB, un video se puede
 * editar y exportar en RR Motion pero todavía no se puede entregar aquí.
 */
const TABLA_AUDITORIA = 'rr_hub_material';

/** Límites de la metadata que llega del navegador. */
export const LIMITES_MATERIAL = {
  id: 64,
  nombre: 200,
  cliente: 80,
  cuentaGoogle: 200,
  detalle: 500,
} as const;

/** Tamaño máximo del base64 aceptado antes de decodificarlo (50 MB + margen). */
export const MAX_BYTES_ENTREGA_BASE64 = Math.ceil((TAMANO_MAX_ENTREGA * 4) / 3) + 4096;

export type MetaMaterialValidada = {
  id: string;
  nombre: string;
  mimeType: string | null;
  cliente: string;
  detalle: string | null;
};

export type ResultadoMetaMaterial =
  | { ok: true; meta: MetaMaterialValidada }
  | { ok: false; status: number; error: string };

/** Los eventos que el navegador puede registrar; `entrega` la escribe solo la ruta. */
export function eventoRegistrable(valor: unknown): 'subida' | 'registro' | null {
  return valor === 'subida' || valor === 'registro' ? valor : null;
}

/**
 * Valida la metadata del material y fija el cliente al de la sesión.
 *
 * El `cliente` del cuerpo es solo una afirmación: si viene con otro cliente la
 * petición se rechaza, y si falta se usa el de la cookie. Tampoco se acepta
 * `persona` del cuerpo: el actor siempre sale de la sesión firmada.
 */
export function validarMetaMaterial(
  crudo: unknown,
  clienteSesion: string,
  opciones: { requiereMime?: boolean } = {},
): ResultadoMetaMaterial {
  const clienteCanonico = clienteSesion.trim().toLowerCase();
  if (!clienteCanonico) {
    return { ok: false, status: 400, error: 'Falta el cliente de la sesión.' };
  }
  if (!crudo || typeof crudo !== 'object' || Array.isArray(crudo)) {
    return { ok: false, status: 400, error: 'Falta el material.' };
  }
  const material = crudo as Record<string, unknown>;

  if (typeof material.id !== 'string') {
    return { ok: false, status: 400, error: 'El material no tiene identificación.' };
  }
  const id = material.id.trim();
  if (!id) return { ok: false, status: 400, error: 'El material no tiene identificación.' };
  if (id.length > LIMITES_MATERIAL.id) {
    return { ok: false, status: 400, error: 'La identificación del material es demasiado larga.' };
  }

  if (typeof material.nombre !== 'string') {
    return { ok: false, status: 400, error: 'El material no tiene nombre.' };
  }
  const nombre = material.nombre.trim();
  if (!nombre) return { ok: false, status: 400, error: 'El material no tiene nombre.' };
  if (nombre.length > LIMITES_MATERIAL.nombre) {
    return { ok: false, status: 400, error: 'El nombre del material es demasiado largo.' };
  }

  if (material.cliente !== undefined && material.cliente !== null) {
    if (typeof material.cliente !== 'string') {
      return { ok: false, status: 400, error: 'El cliente del material no es válido.' };
    }
    const cliente = material.cliente.trim();
    if (cliente.length > LIMITES_MATERIAL.cliente) {
      return { ok: false, status: 400, error: 'El cliente del material es demasiado largo.' };
    }
    if (cliente && cliente.toLowerCase() !== clienteCanonico) {
      return {
        ok: false,
        status: 403,
        error: 'Ese material es de otro cliente. Entra con su código.',
      };
    }
  }

  let mimeType: string | null = null;
  if (opciones.requiereMime) {
    const mime = typeof material.mimeType === 'string' ? material.mimeType.trim().toLowerCase() : '';
    if (!mime || mime.length > 100) {
      return { ok: false, status: 400, error: 'La versión final no tiene un tipo de archivo válido.' };
    }
    if (!(TIPOS_DE_IMAGEN as readonly string[]).includes(mime)) {
      return {
        ok: false,
        status: 415,
        error: 'El almacenamiento de entrega solo admite imágenes. El video va como «Próximamente».',
      };
    }
    mimeType = mime;
  }

  let detalle: string | null = null;
  if (material.detalle !== undefined && material.detalle !== null) {
    if (typeof material.detalle !== 'string') {
      return { ok: false, status: 400, error: 'El detalle del material no es válido.' };
    }
    const limpio = material.detalle.trim();
    if (limpio.length > LIMITES_MATERIAL.detalle) {
      return { ok: false, status: 400, error: 'El detalle del material es demasiado largo.' };
    }
    detalle = limpio || null;
  }

  return {
    ok: true,
    meta: { id, nombre, mimeType, cliente: clienteCanonico, detalle },
  };
}

/** Valida la cuenta de Google opcional: es metadata, no identidad. */
export function validarCuentaGoogle(
  valor: unknown,
): { ok: true; valor: string | null } | { ok: false; error: string } {
  if (valor === undefined || valor === null) return { ok: true, valor: null };
  if (typeof valor !== 'string') {
    return { ok: false, error: 'La cuenta de Google no es válida.' };
  }
  const limpio = valor.trim();
  if (!limpio) return { ok: true, valor: null };
  if (limpio.length > LIMITES_MATERIAL.cuentaGoogle) {
    return { ok: false, error: 'La cuenta de Google es demasiado larga.' };
  }
  return { ok: true, valor: limpio };
}

/** Decodifica la versión final en base64 con tope previo al decode. */
export function decodificarEntregaBase64(
  base64: unknown,
): { ok: true; bytes: Uint8Array } | { ok: false; status: number; error: string } {
  if (typeof base64 !== 'string' || !base64) {
    return { ok: false, status: 400, error: 'La versión final llegó vacía.' };
  }
  if (base64.length > MAX_BYTES_ENTREGA_BASE64) {
    return {
      ok: false,
      status: 413,
      error: 'La versión final supera los 50 MB del almacenamiento de entrega.',
    };
  }
  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
  } catch {
    return { ok: false, status: 400, error: 'La versión final llegó corrupta.' };
  }
  if (!bytes.length) {
    return { ok: false, status: 400, error: 'La versión final llegó vacía.' };
  }
  if (bytes.length > TAMANO_MAX_ENTREGA) {
    return {
      ok: false,
      status: 413,
      error: 'La versión final supera los 50 MB del almacenamiento de entrega.',
    };
  }
  return { ok: true, bytes };
}

export type EntradaEvento = {
  evento: EventoMaterial;
  materialId: string;
  nombre: string;
  cliente: string | null;
  /** Quién lo hizo en el hub. */
  persona: string;
  /** Con qué cuenta de Google, si la acción tocó Drive. */
  cuentaGoogle?: string | null;
  detalle?: string | null;
};

/** Minutos de vida del enlace firmado de entrega. */
export function minutosDeEntrega(): number {
  const crudo = Number.parseInt(process.env.HUB_ENTREGA_URL_MINUTOS ?? '', 10);
  if (!Number.isFinite(crudo) || crudo <= 0) return 60;
  return Math.min(crudo, 60 * 24 * 7);
}

/**
 * Registro de demostración.
 *
 * Sin credenciales de Supabase no hay tabla donde escribir, y un módulo que
 * se queda mudo no se puede ni probar ni documentar. En demo esto vive en
 * memoria: se reinicia con el proceso, y eso se dice en la interfaz.
 */
const eventosDemo: EventoMaterialFila[] = [];

/**
 * El payload que se guarda en `rr_hub_audit_log`.
 *
 * La escritura la hace la RUTA (`/api/material/[accion]`), no este módulo: la
 * regla del repo es que ninguna tabla `rr_hub_*` se escribe desde `src/lib`.
 * Aquí solo se prepara el registro.
 */
export function payloadDeEvento(entrada: EntradaEvento): Record<string, unknown> {
  return {
    tabla: TABLA_AUDITORIA,
    op: 'INSERT',
    row_id: entrada.materialId,
    antes: null,
    despues: {
      evento: entrada.evento,
      materialId: entrada.materialId,
      nombre: entrada.nombre,
      cliente: entrada.cliente,
      persona: entrada.persona,
      cuentaGoogle: entrada.cuentaGoogle ?? null,
      detalle: entrada.detalle ?? null,
    },
  };
}

/** Guarda el evento en el registro de demostración (sin base de datos). */
export function registrarEventoDemo(entrada: EntradaEvento): void {
  eventosDemo.unshift({
    id: `demo-${eventosDemo.length + 1}`,
    at: new Date().toISOString(),
    evento: entrada.evento,
    materialId: entrada.materialId,
    nombre: entrada.nombre,
    cliente: entrada.cliente,
    persona: entrada.persona,
    cuentaGoogle: entrada.cuentaGoogle ?? null,
    detalle: entrada.detalle ?? null,
  });
}

/** El registro completo, del más reciente al más antiguo. */
export async function leerEventosMaterial(cliente?: string | null): Promise<EventoMaterialFila[]> {
  if (DEMO_MODE) {
    const filtrados = cliente
      ? eventosDemo.filter((e) => !e.cliente || e.cliente === cliente)
      : eventosDemo;
    return filtrados;
  }

  const service = await createServiceClient();
  if (!service) return [];

  const { data, error } = await service
    .from('rr_hub_audit_log')
    .select('id, at, row_id, despues')
    .eq('tabla', TABLA_AUDITORIA)
    .order('at', { ascending: false })
    .limit(200);

  if (error) return [];

  const filas = (data ?? [])
    .map((fila) => filaDeEvento(fila))
    .filter((fila): fila is EventoMaterialFila => fila !== null);

  if (!cliente) return filas;
  return filas.filter((fila) => !fila.cliente || fila.cliente === cliente);
}

/** El material que ya está registrado, deducido del registro de auditoría. */
export async function materialRegistrado(cliente?: string | null) {
  const filas = await leerEventosMaterial(cliente);
  const porMaterial = new Map<string, EventoMaterialFila>();
  for (const fila of filas) {
    const actual = porMaterial.get(fila.materialId);
    if (!actual) porMaterial.set(fila.materialId, fila);
  }
  return [...porMaterial.values()];
}

export type ResultadoEntrega = {
  ok: boolean;
  ruta: string | null;
  /** Enlace firmado. Vence; no es una URL pública. */
  enlace: string | null;
  /** Cuándo vence, en ISO. */
  vence: string | null;
  minutos: number;
  /** true cuando el enlace es de demostración y no abre un archivo real. */
  demo?: boolean;
  error?: string;
};

/**
 * Copia la versión final al almacenamiento privado y devuelve un enlace
 * firmado que vence.
 *
 * SOLO se entrega la versión final: el servidor no sabe qué es «final» ni
 * qué es «borrador» — quien llama decide eso y lo deja escrito en el
 * registro. Lo que el servidor SÍ comprueba es lo que el bucket no negocia:
 * que sea una imagen de verdad y que quepa en 50 MB.
 */
export async function entregarVersionFinal({
  cliente,
  materialId,
  nombre,
  mimeType,
  bytes,
}: {
  cliente: string;
  materialId: string;
  nombre: string;
  mimeType: string;
  bytes: Uint8Array;
}): Promise<ResultadoEntrega> {
  const minutos = minutosDeEntrega();
  const service = await createServiceClient();

  if (DEMO_MODE) {
    // En demostración no hay almacenamiento privado, así que el enlace es de
    // ejemplo y NO abre un archivo. Se marca como demo para que la interfaz
    // lo diga: un enlace que no abre nada y no lo avisa es una mentira.
    return {
      ok: true,
      ruta: `demo/${cliente}/entregas/${materialId}/${nombre}`,
      enlace: `https://ejemplo.local/entrega-demo/${materialId}?vence=${Date.now() + minutos * 60_000}`,
      vence: new Date(Date.now() + minutos * 60_000).toISOString(),
      minutos,
      demo: true,
    };
  }

  if (!service) {
    // Sin base no hay almacenamiento privado: se dice, en vez de devolver un
    // enlace inventado que no abre nada.
    return {
      ok: false,
      ruta: null,
      enlace: null,
      vence: null,
      minutos,
      error: 'El servidor no tiene la configuración de Supabase: la entrega queda pendiente.',
    };
  }

  if (!bytes.length) {
    return { ok: false, ruta: null, enlace: null, vence: null, minutos, error: 'La versión final llegó vacía.' };
  }
  if (bytes.length > TAMANO_MAX_ENTREGA) {
    return {
      ok: false,
      ruta: null,
      enlace: null,
      vence: null,
      minutos,
      error: 'La versión final supera los 50 MB del almacenamiento de entrega.',
    };
  }

  const ruta = rutaDeEntrega(cliente, materialId, nombre);

  const { error: errorSubida } = await service.storage
    .from(BUCKET_MATERIAL)
    .upload(ruta, bytes, { upsert: false, contentType: mimeType });
  if (errorSubida) {
    return {
      ok: false,
      ruta: null,
      enlace: null,
      vence: null,
      minutos,
      error: `No se pudo guardar la versión final: ${errorSubida.message}`,
    };
  }

  const { data: firmado, error: errorFirma } = await service.storage
    .from(BUCKET_MATERIAL)
    .createSignedUrl(ruta, minutos * 60);
  if (errorFirma || !firmado?.signedUrl) {
    return {
      ok: false,
      ruta,
      enlace: null,
      vence: null,
      minutos,
      error: 'El archivo se guardó, pero no se pudo firmar el enlace.',
    };
  }

  return {
    ok: true,
    ruta,
    enlace: firmado.signedUrl,
    vence: new Date(Date.now() + minutos * 60_000).toISOString(),
    minutos,
  };
}
