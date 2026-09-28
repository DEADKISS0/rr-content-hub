/**
 * La biblioteca de anuncios: catálogo de piezas de pauta ya producidas.
 *
 * Este módulo es la REGLA, no el transporte. Contiene lo que se puede
 * afirmar sobre un anuncio —qué se puede elegir, qué se lleva a la pieza nueva
 * y qué se avisa— para poder probarlo sin base de datos ni navegador, que es
 * el mismo criterio que usan `flow.ts`, `reference.ts` y `idea-cover.ts`.
 *
 * La razón de que la ficha se LEA por relación y no se copie en la pieza está en
 * la migración `20260928_hub_ad_library.sql`: si 13 piezas de pauta copiaran
 * hoy el copy de un anuncio, quedarían desincronizadas la semana que el anuncio
 * se corrija. La verdad tiene una sola casa.
 */

/** Un anuncio de la biblioteca, tal como se lee de la base. */
export type AdEntry = {
  id: string;
  project_id: string;
  name: string;
  platform: string;
  format: string;
  external_url: string;
  cover_url: string | null;
  objective: string;
  copy_text: string | null;
  brand: string | null;
  audience: string | null;
  metrics_note: string | null;
  active: boolean;
  created_at: string;
};

/**
 * Lo que se lleva la pieza nueva cuando se elige un anuncio.
 *
 * No es la ficha entera: es lo que la pieza realmente necesita para no quedar
 * huérfana. El resto (marca, público, métricas) se lee del anuncio cuando
 * hace falta, y se actualiza solo cuando el anuncio cambia.
 */
export type AdPick = {
  /** El puntero que se guarda en `rr_hub_ideas.ad_id`. */
  adId: string;
  /** El link del anuncio, que pasa a ser la referencia visual de la pieza. */
  referenceUrl: string;
  /** Propuestas de título y objetivo cuando aún están vacías. */
  suggestedTitle: string;
  suggestedObjective: string;
};

/**
 * Qué se puede elegir de la biblioteca.
 *
 * Un anuncio sin link no se puede elegir: la pieza se quedaría sin referencia,
 * y una pauta sin referencia es una pauta que el cliente no puede revisar. Un
 * anuncio inactivo se puede elegir (es histórico, y a veces se replica) pero
 * entra en la lista con un aviso en vez de desaparecer en silencio: si una
 * opción no aparece, quien no sabe por qué cree que la biblioteca está vacía.
 */
export function esElegible(ad: Pick<AdEntry, 'external_url' | 'active'>): boolean {
  return /^https?:\/\//i.test(ad.external_url.trim()) && ad.active;
}

/** El motivo por el que un anuncio no es elegible, o `null` si lo es. */
export function motivoNoElegible(
  ad: Pick<AdEntry, 'external_url' | 'active'>,
): string | null {
  if (!/^https?:\/\//i.test(ad.external_url.trim())) {
    return 'Este anuncio no tiene un enlace público, así que la pieza se quedaría sin referencia.';
  }
  if (!ad.active) return 'Anuncio marcado como no vigente. Se puede elegir igual, pero conviene saberlo.';
  return null;
}

/**
 * Lo que se rellena en el formulario al elegir un anuncio.
 *
 * El título y el objetivo propuestos NUNCA pisan lo que la persona ya escribió:
 * elegir una referencia no borra el trabajo previo, y un campo que se vacía
 * solo al hacer clic es un campo que nadie cree. Por eso se devuelve `null` en
 * los que ya tienen contenido y quien llama solo los usa si vienen vacíos.
 */
export function armarPickedAd(
  ad: AdEntry,
  actual: { title: string; objective: string; reference: string },
): AdPick {
  const titulo = actual.title.trim();
  const objetivo = actual.objective.trim();
  return {
    adId: ad.id,
    referenceUrl: ad.external_url.trim(),
    // Propuesta, no imponente: si ya hay texto, se devuelve vacío y el
    // formulario lo conserva.
    suggestedTitle: titulo ? '' : `${ad.name} · ${ad.format}`.trim(),
    suggestedObjective: objetivo ? '' : ad.objective.trim(),
  };
}

/**
 * La biblioteca vacía es un estado, no un error.
 *
 * Devuelve un texto que explica qué hacer en vez de dejar el hueco mudo: quien
 * abre la biblioteca y no ve nada tiene que leer por qué, no buscar el fallo.
 */
export function mensajeVacia(): string {
  return (
    'Todavía no hay anuncios en la biblioteca. ' +
    'Se cargan desde la pantalla de la biblioteca, y desde aquí puedes pegar el link a mano como siempre.'
  );
}

/**
 * Filtra la biblioteca por lo que la persona está escribiendo.
 *
 * Busca en el nombre, la plataforma, la marca y el objetivo, en minúsculas y
 * sin acentos. Lo de quitar acentos no es adorno: se escribe "pauta" y se
 * busca con tilde, y un filtro que no normaliza deja fuera lo que el usuario
 * acaba de escribir.
 */
export function filtrarAds(ads: AdEntry[], texto: string): AdEntry[] {
  const limpio = normalizar(texto);
  if (!limpio) return ads;
  return ads.filter((ad) =>
    [ad.name, ad.platform, ad.format, ad.brand ?? '', ad.audience ?? '', ad.objective]
      .map(normalizar)
      .some((campo) => campo.includes(limpio)),
  );
}

/** Sin acentos y en minúsculas, para que buscar "pauta" encuentre "Pauta". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}
