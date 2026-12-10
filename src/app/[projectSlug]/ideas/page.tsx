import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getIdeas, getProject } from '@/lib/data';
import { rolEnProyecto } from '@/lib/project-guard';
import { IdeasBoard } from '@/components/ideas-board';

export async function generateMetadata({ params }: { params: Promise<{ projectSlug: string }> }): Promise<Metadata> {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) return { title: 'Proyecto no encontrado | RR Content Hub' };
  return {
    title: `Banco de ideas · ${project.name} | RR Content Hub`,
    description: `Todas las ideas en marcha de ${project.name}`,
  };
}

export default async function IdeasList({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  /*
   * El rol lo resuelve el SERVIDOR con el mismo resolvedor que el tablero, la
   * ficha y la API (`rolEnProyecto`). `ProjectMap` lo exige para poder arrastrar
   * y una prop opcional dejaría el banco sin movimientos sin que nadie se
   * entere; acá se lo pasamos ya resuelto, sin inventar ni un default.
   */
  const veredicto = await rolEnProyecto(project.id);
  const ideas: any[] = await getIdeas(project.id);

  return (
    <main className="min-h-screen bg-negro">
      <header className="border-b border-blanco-20 px-3 py-3 md:px-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
          <Link href={`/${projectSlug}`} className="inline-flex min-h-[44px] items-center font-mono text-xs text-blanco-60 hover:text-blanco">← DASHBOARD</Link>
          <h1 className="font-display text-xl font-bold text-blanco sm:text-2xl">Banco de ideas</h1>
          {veredicto.puedeEscribir && <Link href={`/${projectSlug}/ideas/nueva`} className="btn-brutal">+ NUEVA</Link>}
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-3 py-4 md:px-10 md:py-8">
        <div className="mb-5 hidden flex-wrap items-end justify-between gap-4 md:flex">
          <div>
            <p className="eyebrow">{project.name} · CONTENT_PIPELINE</p>
            <h2 className="display-title">Ideas en marcha.</h2>
          </div>
          <p className="font-mono text-xs text-blanco-60">{ideas.length} registros · orgánico + pauta</p>
        </div>
        {process.env.VERCEL_ENV === 'preview' && !process.env.HUB_BOARD_PREVIEW_DB_REF && (
          <div className="mb-4 flex flex-wrap items-center gap-2 border border-mostaza px-3 py-2 text-sm text-blanco">
            <p>Esta vista previa no guarda cambios en piezas reales.</p>
            <Link className="min-h-[44px] content-center font-semibold text-mostaza underline" href="/prueba-piezas">Probar el tablero táctil</Link>
          </div>
        )}
        <IdeasBoard ideas={ideas} projectSlug={projectSlug} role={veredicto.rol} />
      </div>
    </main>
  );
}
