/**
 * Los clientes que el hub enseña.
 *
 * DESDE 2026-10-02: LA BASE ES LA LISTA.
 *
 * QUE PASABA, Y POR QUE ERA UN BUG DE VERDAD
 *
 * Este archivo tenía `CLIENTES_CONOCIDOS = ['wundeer', 'candilejas']`: una lista
 * fija de DOS clientes, escrita a mano. En la base hay CUATRO (BOGA, Candilejas,
 * Satiro Sushi y Wundeer), y la lista se quedó atrás cuando se dieron de alta
 * BOGA y Satiro.
 *
 * La consecuencia medida en producción, con la puerta ya abierta:
 *
 *   200  /candilejas
 *   200  /wundeer
 *   404  /boga           <- existe, tiene ideas, y no se podía abrir
 *   404  /satiro         <- ídem
 *
 * Y lo peor: la portada abría el primer cliente por orden alfabético, que era
 * BOGA, y su propio enlace llevaba a un 404. Una portada que ofrece un enlace
 * que no abre.
 *
 * POR QUE NO SE "ARREGLA" AÑADIENDO LOS DOS NOMBRES
 *
 * Porque es la misma clase de bug, dos meses más tarde. Una lista de clientes
 * escrita a mano es una promesa de que no se la va a actualizar, y ya falló una
 * vez. Con la puerta abierta, la pregunta ya no es "qué clientes hay" sino
 * "qué clientes hay en la base", y esa la responde la base con una consulta.
 *
 * LO QUE SE MANTIENE, Y POR QUE
 *
 * El filtro sigue existiendo: un `?projectSlug=inventado` tiene que dar 404 y no
 * una pantalla vacía. Lo que cambia es de dónde sale la respuesta.
 *
 * `clienteExiste` es async porque consulta. Eso obliga a los cinco sitios que la
 * usaban a esperar, y eso es lo correcto: la lista ya no está en el código, y
 * quien la use tiene que enterarse de que hay una base detrás.
 */

/**
 * ¿Existe este cliente?
 *
 * Consulta `rr_hub_projects` por service role, que es lo que ya usan el resto de
 * `lib/data.ts` para leer proyectos. Un slug que no existe en la base da 404: ni
 * una página vacía, ni un error de permisos, ni un mensaje que diga "no hay
 * proyectos".
 *
 * Y una fila que exista NO significa que se pueda escribir: eso lo decide
 * `rr_hub_access` en el guard de cada mutación, que es un sitio distinto y sigue
 * cerrado.
 */
export async function clienteExiste(slug?: string | null): Promise<boolean> {
  if (!slug) return false;
  const { createServiceClient } = await import('./supabase/service');
  const supabase = await createServiceClient();
  if (!supabase) {
    // Sin service key no se puede comprobar. Se devuelve false, que es la
    // respuesta conservadora: antes devolvía la lista fija y mentia lo mismo que no
    // comprobar nada. Un 404 no es una mentira, es una ausencia de datos.
    return false;
  }
  const { data } = await supabase
    .from('rr_hub_projects')
    .select('slug')
    .eq('slug', slug)
    .maybeSingle();
  return Boolean(data);
}

import { catalogoIncluye } from './config';

/**
 * ¿Este cliente se ve desde la sesión que hay abierta?
 *
 * El CATÁLOGO decide (S1/S3, 2026-11-17): `catalogoIncluye` responde por cada
 * slug, con o sin sesión. Dentro del catálogo se ve siempre —esa es la regla de
 * «cambiar entre clientes del catálogo»—, y fuera del catálogo no se abre ni con
 * una cookie válida: un cliente oculto en el listado y abierto por la URL no
 * está oculto.
 *
 * Lo que NO se abre: escribir. `clienteEsVisible` es visibilidad de lectura; el
 * guard de cada mutación sigue preguntando la fila de `rr_hub_access`.
 *
 * La firma conserva los dos parámetros porque son el contrato de los cuatro
 * llamadores. La sesión NO se compara con el slug: hacerlo era el 404 al cambiar
 * de cliente. `catalogoIncluye` es la única fuente de la lista.
 */
export function clienteEsVisible(slug: string, proyectoDeLaSesion: string | null | undefined): boolean {
  return catalogoIncluye(slug);
}