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
    <main className="rr-ideas min-h-screen bg-negro">
      <header className="px-4 pt-5 md:px-10">
        <div className="rr-studio-route mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <div className="min-w-0 flex-1 basis-60">
            <nav aria-label="Ruta del proyecto" className="text-sm text-blanco-70"><Link href={`/${projectSlug}`} className="underline decoration-blanco-40 underline-offset-4 hover:text-blanco">{project.name}</Link><span aria-hidden="true"> / </span><span aria-current="page">Piezas</span></nav>
            <h1 className="mt-3 font-display text-4xl font-bold tracking-tight text-blanco md:text-6xl">Banco de ideas</h1>
            <p className="mt-3 max-w-xl text-base leading-7 text-blanco-80">Elige una pieza para ver su brief, etapa y siguiente paso.</p>
          </div>
          <Link href={`/${projectSlug}/ideas/nueva`} className="rr-work-primary btn-brutal min-h-[44px]">+ Nueva idea</Link>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-5 py-8 md:px-10">
        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <h2 className="font-display text-2xl font-semibold text-blanco">Piezas del proyecto</h2>
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-xs text-blanco-70">{ideas.length} registros · orgánico + pauta</p>
            <Link className="btn-ghost min-h-[44px]" href={`/${projectSlug}/material`}>Ir a Estudio <span aria-hidden="true">↗</span></Link>
          </div>
        </div>
        <div className="rr-ideas-board"><IdeasBoard ideas={ideas} projectSlug={projectSlug} role={veredicto.rol} /></div>
      </div>
    </main>
  );
}
