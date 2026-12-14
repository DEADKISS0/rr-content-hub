import 'server-only';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEMO_MODE } from './demo-mode';
import type { Idea } from './demo-data';
import type { WorkflowStatus } from './flow';

type EstadoOperativo = 'activo' | 'interno' | 'historico' | 'pausado';
type Pieza = Omit<Idea, 'status'> & { status: WorkflowStatus; origen: 'manual' | 'asistente'; updated_at?: string };
export type ProyectoPreview = {
  id: string; slug: string; name: string; client_name: string; brand_primary_color: string | null;
  description: string; operativo: EstadoOperativo; bankCount: number; ideas: Pieza[];
};
type CatalogoPreview = { capturedAt: string; projects: ProyectoPreview[] };

export function catalogoActualDePreview(): CatalogoPreview | null {
  if (!DEMO_MODE || process.env.RR_FIVE_USE_SNAPSHOT !== 'true') return null;
  // Archivo generado en la copia de trabajo, nunca en Git ni en producción.
  const parsed: unknown = JSON.parse(readFileSync(join(process.cwd(), '.rr-five-preview-catalog.json'), 'utf8'));
  const c = parsed as Partial<CatalogoPreview> | null;
  if (!c || typeof c.capturedAt !== 'string' || !Array.isArray(c.projects) || !c.projects.length ||
      c.projects.some((p) => !p || !/^[a-z0-9-]+$/.test(p.slug) || typeof p.name !== 'string' ||
        !['activo','interno','historico','pausado'].includes(p.operativo) || !Array.isArray(p.ideas) ||
        p.bankCount !== p.ideas.length)) {
    throw new Error('El corte de clientes de la vista de prueba no pudo validarse.');
  }
  return c as CatalogoPreview;
}

export function estaAbiertoEnPreview(proyecto: ProyectoPreview) {
  return proyecto.operativo === 'activo' || proyecto.operativo === 'interno';
}
