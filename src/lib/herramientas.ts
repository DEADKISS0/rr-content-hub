/**
 * 2026-12-14, Santiago: «un apartado que diga skills o tools… que desde ahí se
 * pueda ver visualmente todos los accesos que tienen estos repositorios, porque
 * todos tienen su dashboard».
 *
 * La lista concreta de repositorios se confirma en el canal Redes RR Aliados.
 * Agregar una herramienta es agregar una fila aquí: nombre, para qué sirve, en
 * qué etapa se usa y la dirección de su dashboard. Sin dirección, la tarjeta
 * se pinta como «por conectar» en vez de con un enlace roto.
 */
export type Etapa = 'idea' | 'guion' | 'generar' | 'editar' | 'publicar';

export type Herramienta = {
  nombre: string;
  para: string;
  etapa: Etapa;
  /** Dashboard de la herramienta. Vacío = todavía no está conectada. */
  url?: string;
  /** `local` corre en el computador del equipo; `web` se abre en el navegador. */
  donde: 'web' | 'local';
};

export const ETAPAS: { key: Etapa; label: string }[] = [
  { key: 'idea', label: 'Ideas y referencias' },
  { key: 'guion', label: 'Guion y prompts' },
  { key: 'generar', label: 'Generar con IA' },
  { key: 'editar', label: 'Editar' },
  { key: 'publicar', label: 'Copies y publicación' },
];

export const HERRAMIENTAS: Herramienta[] = [
  { nombre: 'Google Flow', para: 'Video con IA desde prompts de fondo, personaje y texto.', etapa: 'generar', url: 'https://labs.google/fx/tools/flow', donde: 'web' },
  { nombre: 'RR Imagen', para: 'Editor de foto dentro del Hub.', etapa: 'editar', donde: 'web', url: 'editar/foto' },
  { nombre: 'RR Motion', para: 'Editor de video dentro del Hub.', etapa: 'editar', donde: 'web', url: 'editar/video' },
  { nombre: 'Análisis de referencias', para: 'Pega un video o perfil y saca escenas, guion y prompts.', etapa: 'idea', donde: 'local' },
];
