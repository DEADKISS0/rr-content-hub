'use client';

import { ProjectMap, type BoardIdea, type ModoFiltro } from './project-map';

/**
 * Banco de ideas. Antes tenía su propio set de filtros y su propio tablero
 * (FlowBoard): dos vistas distintas para las mismas piezas. Ahora reusa el mapa
 * —una sola gramática visual y un solo lugar donde arreglar algo.
 */
export function IdeasBoard({ ideas, projectSlug, role, inicial }: { ideas: BoardIdea[]; projectSlug: string; role: string; inicial?: { modo?: ModoFiltro; etapa?: string } }) {
  // `role` es OBLIGATORIO y se reenvía tal cual: lo resuelve el servidor en
  // `/ideas` con `rolEnProyecto`, el mismo resolvedor que el tablero y la API.
  // El banco de ideas no puede inventarse un rol: sin él, el arrastre ofrecería
  // movimientos que la transición rechaza.
  return <ProjectMap ideas={ideas} projectSlug={projectSlug} role={role} inicial={inicial} />;
}
