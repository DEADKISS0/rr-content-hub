/**
 * 2026-12-14, Santiago: «un apartado que diga skills o tools… que desde ahí se
 * pueda ver visualmente todos los accesos» y «no entiendo en dónde dejaste lo de
 * RR Motion, RR Imagen, eso tiene que estar muchísimo más explicado, los flujos
 * mejores».
 *
 * Cada herramienta dice para qué sirve, en qué paso de la pieza entra y cómo se
 * usa en tres pasos. Agregar una es agregar una fila. Sin `url`, la tarjeta dice
 * «en preparación» en vez de pintar un enlace roto. La lista de repositorios de
 * IA se confirma en el canal Redes RR Aliados.
 */
export type Etapa = 'idea' | 'generar' | 'editar';

export type Herramienta = {
  nombre: string;
  /** Una línea: qué es. */
  que: string;
  /** Para qué piezas sirve. */
  para: string;
  etapa: Etapa;
  /** Cómo se usa, en tres pasos cortos. */
  pasos: [string, string, string];
  /** Dirección: interna (`editar/foto`) o externa (`https://…`). Vacía = en preparación. */
  url?: string;
  /** Icono de la tarjeta (un emoji: no pesa y se entiende). */
  icono: string;
};

export const ETAPAS: { key: Etapa; label: string; ayuda: string }[] = [
  { key: 'editar', label: 'Editar', ayuda: 'Del crudo a la pieza final, sin salir del Hub.' },
  { key: 'generar', label: 'Generar con IA', ayuda: 'Para las piezas marcadas «Con IA».' },
  { key: 'idea', label: 'Ideas y referencias', ayuda: 'De un video de referencia a un guion y sus prompts.' },
];

export const HERRAMIENTAS: Herramienta[] = [
  {
    nombre: 'RR Imagen',
    icono: '🖼️',
    que: 'El editor de foto de RR Aliados.',
    para: 'Carruseles, portadas y posts de imagen.',
    etapa: 'editar',
    url: 'editar/foto',
    pasos: [
      'Descarga la foto de la pieza o del Estudio.',
      'Ábrela aquí: recorta al formato, ajusta luz y color y pon el texto.',
      'Exporta y súbela a la pieza como nueva versión.',
    ],
  },
  {
    nombre: 'RR Motion',
    icono: '🎬',
    que: 'El editor de video de RR Aliados.',
    para: 'Reels, historias y cortes de video.',
    etapa: 'editar',
    url: 'editar/video',
    pasos: [
      'Descarga el crudo de la pieza.',
      'Ábrelo aquí: corta, ordena las tomas y agrega texto.',
      'Exporta y sube el corte a la pieza (edición v1, v2 o final).',
    ],
  },
  {
    nombre: 'Google Flow',
    icono: '✨',
    que: 'Video con IA de Google.',
    para: 'Piezas que no se graban.',
    etapa: 'generar',
    url: 'https://labs.google/fx/tools/flow',
    pasos: [
      'En la pieza, marca «Con IA».',
      'Copia de su ficha los prompts de fondo, personaje y texto.',
      'Genera en Flow y sube el resultado a la pieza.',
    ],
  },
  {
    nombre: 'Análisis de referencias',
    icono: '🔎',
    que: 'Convierte un video de referencia en guion y prompts.',
    para: 'Arrancar una pieza desde un video o un perfil que funciona.',
    etapa: 'idea',
    pasos: [
      'Pega el enlace del video o del perfil.',
      'Sale el análisis escena por escena, el guion y los prompts.',
      'Todo queda en la ficha de IA de la pieza.',
    ],
  },
];
