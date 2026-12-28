import { idDriveValido } from './drive';

/**
 * Enlaces de Google Drive para entregar contenido ya editado.
 *
 * Esto es lógica pura y compartida por la API, la ficha del cliente y la vista
 * de auditoría. La regla es positiva y estrecha: solo hosts exactos de Google
 * (`drive.google.com` o `docs.google.com`), siempre HTTPS, y solo formas de
 * archivo o documento que se puedan convertir a una URL canónica `/preview`.
 *
 * Validar la URL NO concede acceso al archivo: el iframe sigue dependiendo de
 * los permisos de compartir que el dueño tenga puestos en Drive. Por eso el
 * resultado trae también una URL visible de respaldo.
 */

const MAX_URL = 2048;
const TIPOS_DOCS: Record<string, { tipo: 'document' | 'spreadsheet' | 'presentation'; recurso: string }> = {
  document: { tipo: 'document', recurso: 'document' },
  spreadsheets: { tipo: 'spreadsheet', recurso: 'spreadsheets' },
  presentation: { tipo: 'presentation', recurso: 'presentation' },
};

export type EnlaceDrive = {
  id: string;
  tipo: 'file' | 'document' | 'spreadsheet' | 'presentation';
  /** URL canónica para el iframe; nunca es el enlace crudo que pegó la persona. */
  embedUrl: string;
  /** URL canónica visible para abrir el archivo cuando no se puede embeber. */
  fallbackUrl: string;
};

function urlHttps(texto: unknown): URL | null {
  if (typeof texto !== 'string') return null;
  const limpio = texto.trim();
  if (!limpio || limpio.length > MAX_URL) return null;
  let url: URL;
  try {
    url = new URL(limpio);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (url.port) return null;
  return url;
}

function enlaceDeArchivo(id: string): EnlaceDrive {
  return {
    id,
    tipo: 'file',
    embedUrl: `https://drive.google.com/file/d/${id}/preview`,
    fallbackUrl: `https://drive.google.com/file/d/${id}/view`,
  };
}

/**
 * Parsea un enlace de Drive o de Google Docs/Sheets/Slides.
 *
 * Devuelve `null` para cualquier cosa que no sea un archivo soportado: dominios
 * parecidos, `http:`, `javascript:`, `data:`, carpetas, ids malformados o
 * rutas que no sean las conocidas. Las consultas de compartir (`usp=sharing`,
 * etc.) se ignoran al construir las URLs canónicas.
 */
export function parsearEnlaceDrive(valor: unknown): EnlaceDrive | null {
  const url = urlHttps(valor);
  if (!url) return null;

  const host = url.hostname.toLowerCase();
  const path = url.pathname.replace(/\/+$/, '') || '/';

  if (host === 'drive.google.com') {
    const archivo = path.match(/^\/file\/d\/([^/]+)\/(?:view|preview)$/);
    if (archivo) {
      const id = archivo[1];
      if (!idDriveValido(id) || id !== id.trim()) return null;
      return enlaceDeArchivo(id);
    }

    if (path === '/open') {
      const ids = url.searchParams.getAll('id');
      if (ids.length !== 1) return null;
      const id = ids[0];
      if (!idDriveValido(id) || id !== id.trim()) return null;
      return enlaceDeArchivo(id);
    }

    return null;
  }

  if (host === 'docs.google.com') {
    const documento = path.match(/^\/(document|spreadsheets|presentation)\/d\/([^/]+)(?:\/(?:edit|view|preview))?$/);
    if (!documento) return null;
    const [, recurso, id] = documento;
    const tipo = TIPOS_DOCS[recurso];
    if (!tipo || !idDriveValido(id) || id !== id.trim()) return null;
    return {
      id,
      tipo: tipo.tipo,
      embedUrl: `https://docs.google.com/${tipo.recurso}/d/${id}/preview`,
      fallbackUrl: `https://docs.google.com/${tipo.recurso}/d/${id}/edit`,
    };
  }

  return null;
}

/**
 * URL http/https válida para un enlace visible de respaldo (por ejemplo una
 * carpeta de Drive que no se puede incrustar). Rechaza esquemas peligrosos y
 * credenciales embebidas.
 */
export function urlExternaSegura(valor: unknown): string | null {
  if (typeof valor !== 'string') return null;
  const limpio = valor.trim();
  if (!limpio || limpio.length > MAX_URL) return null;
  let url: URL;
  try {
    url = new URL(limpio);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (url.username || url.password) return null;
  if (!url.hostname) return null;
  return url.toString();
}
