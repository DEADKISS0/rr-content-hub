/**
 * Índice y búsqueda global del hub (Auditoría 2, hallazgos I1 e I2, 2026-12-10).
 *
 * Antes la búsqueda vivía solo en el tablero de un cliente, miraba cinco campos y
 * no entendía tildes: «guion» no encontraba «guión». Esto es lo puro (sin red ni
 * base): normalizar, puntuar y ordenar. Los datos los arma `getIndiceBusqueda`.
 */

export type TipoResultado = 'pieza' | 'comentario' | 'ir';

export type EntradaIndice = {
  tipo: TipoResultado;
  /** Lo que se ve en negrita. */
  titulo: string;
  /** Línea de contexto: cliente, fase o un trozo del texto. */
  detalle: string;
  href: string;
  /** Código corto de la pieza (O1, P2), si lo hay. Pesa más que el resto. */
  codigo?: string | null;
  /** Todo el texto donde se busca, además del título. */
  cuerpo?: string;
};

export type Resultado = EntradaIndice & { puntos: number };

/** Minúsculas y sin tildes ni diéresis: «Guión» y «guion» son lo mismo. */
export function normalizar(texto: string | null | undefined): string {
  return (texto ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Puntos de una entrada para una consulta. 0 = no coincide.
 *
 * Cada palabra de la consulta tiene que aparecer en algún sitio (Y lógico), y
 * pesa más donde se lee primero: código exacto > inicio del título > título >
 * cuerpo. Así «o1» da la pieza O1 antes que una que menciona «o1» en un comentario.
 */
export function puntuar(entrada: EntradaIndice, consulta: string): number {
  const palabras = normalizar(consulta).split(/\s+/).filter(Boolean);
  if (!palabras.length) return 0;
  const codigo = normalizar(entrada.codigo);
  const titulo = normalizar(entrada.titulo);
  const resto = normalizar(`${entrada.detalle} ${entrada.cuerpo ?? ''}`);
  let total = 0;
  for (const palabra of palabras) {
    let puntos = 0;
    if (codigo && codigo === palabra) puntos = 100;
    else if (titulo.startsWith(palabra)) puntos = 40;
    else if (titulo.split(/\s+/).some((t) => t.startsWith(palabra))) puntos = 25;
    else if (titulo.includes(palabra)) puntos = 15;
    else if (resto.includes(palabra)) puntos = 5;
    if (!puntos) return 0;
    total += puntos;
  }
  // Las piezas van antes que los comentarios a igualdad de puntos.
  return total + (entrada.tipo === 'pieza' ? 2 : entrada.tipo === 'ir' ? 1 : 0);
}

export function buscar(indice: readonly EntradaIndice[], consulta: string, limite = 20): Resultado[] {
  return indice
    .map((entrada) => ({ ...entrada, puntos: puntuar(entrada, consulta) }))
    .filter((r) => r.puntos > 0)
    .sort((a, b) => b.puntos - a.puntos || a.titulo.localeCompare(b.titulo, 'es'))
    .slice(0, limite);
}

/** Atajos de navegación de un cliente: también se buscan («aprob» → Espera respuesta). */
export function atajosDe(slug: string, nombre: string): EntradaIndice[] {
  const ir = (titulo: string, ruta: string, cuerpo: string): EntradaIndice => ({
    tipo: 'ir', titulo, detalle: nombre, href: `/${slug}${ruta}`, cuerpo,
  });
  return [
    ir('Tablero', '', 'inicio dashboard resumen'),
    ir('Todas las piezas', '/ideas', 'banco ideas lista'),
    ir('Nueva pieza', '/ideas/nueva', 'crear idea agregar'),
    ir('Espera respuesta', '/aprobaciones', 'aprobaciones decidir aprobar cliente'),
    ir('Votación interna', '/ideas/en-votacion', 'votar votos'),
    ir('Plan de publicación', '/redes', 'feed instagram publicar posts pauta'),
    ir('En marcha', '/produccion', 'rodaje edicion produccion'),
    ir('Lo publicado', '/publicaciones', 'publicaciones salio'),
    ir('Métricas', '/metricas', 'resultados numeros'),
    ir('El plan', '/roadmap', 'roadmap calendario sprints'),
  ];
}
