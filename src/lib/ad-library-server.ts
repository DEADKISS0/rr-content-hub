/**
 * La biblioteca de anuncios, leída en el SERVIDOR.
 *
 * Se llama desde el Server Component, así que NO puede usar `fetch` a una ruta
 * relativa: en el servidor no hay URL base y sale `Failed to parse URL from
 * /api/workspace/ads` (medido el 2026-09-28). Por eso va directa a la base con
 * el cliente `service` y el filtro de proyecto puesto a mano, que es
 * exactamente lo que hace la ruta `/api/workspace/ads` para el resto de
 * llamadas. La ruta sigue existiendo: la usa el lado del navegador.
 *
 * Dos decisiones que parecen redundantes y no lo son:
 *
 *   - El filtro por proyecto NO es opcional. `service` salta RLS —eso es lo
 *     suyo—, así que sin este `eq` la función devolvería el catálogo de las
 *     tres marcas a quien esté en cualquiera de ellas.
 *   - Con la puerta cerrada (`NEXT_PUBLIC_AUTH_ENABLED=true`), esta lectura
 *     sigue funcionando igual que la ruta: el control de sesión vive en el
 *     middleware y en `project-guard.ts`, y quien no pasa no llega a renderizar
 *     esta página. Duplicar la comprobación de rol aquí sería una segunda
 *     fuente de verdad para lo mismo.
 *
 * Nunca lanza: devuelve `error` y la lista vacía, porque la biblioteca es un
 * medio para elegir una referencia y no un requisito para crear una pieza.
 */
import { createClient as createServiceClient } from '@supabase/supabase-js';
import type { AdEntry } from './ad-library';

export async function getAdLibraryFromServer(
  projectId: string,
): Promise<{ ads: AdEntry[]; error: string | null }> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    return { ads: [], error: 'Supabase no está configurado en el servidor.' };
  }

  try {
    const service = createServiceClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await service
      .from('rr_hub_ad_library')
      .select('id, project_id, name, platform, format, external_url, cover_url, objective, copy_text, brand, audience, metrics_note, active, created_at')
      // El filtro por proyecto es lo que impide que Wundeer vea los anuncios
      // de Satiro o Boga. `service` salta RLS, así que esto no es opcional.
      .eq('project_id', projectId)
      .order('active', { ascending: false })
      .order('name', { ascending: true });

    if (error) return { ads: [], error: error.message };
    return { ads: (data ?? []).map((row) => normalizarEntrada(row as Record<string, unknown>)), error: null };
  } catch (e) {
    return { ads: [], error: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Los `active` y `created_at` vienen de Postgres como `true`/`"2026-09-01…"`
 * por el cliente `service`, pero el tipo los declara como `boolean` y `string`.
 * Convertirlos aquí evita que cada componente tenga que acordarse, y que un
 * `if (ad.active)` falle en silencio con un string `"false"` —que es truthy— si
 * algún día la fila llega de otro sitio.
 */
function normalizarEntrada(row: Record<string, unknown>): AdEntry {
  return {
    id: String(row.id ?? ''),
    project_id: String(row.project_id ?? ''),
    name: String(row.name ?? ''),
    platform: String(row.platform ?? ''),
    format: String(row.format ?? ''),
    external_url: String(row.external_url ?? ''),
    cover_url: row.cover_url ? String(row.cover_url) : null,
    objective: String(row.objective ?? ''),
    copy_text: row.copy_text ? String(row.copy_text) : null,
    brand: row.brand ? String(row.brand) : null,
    audience: row.audience ? String(row.audience) : null,
    metrics_note: row.metrics_note ? String(row.metrics_note) : null,
    active: row.active === true || row.active === 'true' || row.active === 't',
    created_at: String(row.created_at ?? ''),
  };
}
