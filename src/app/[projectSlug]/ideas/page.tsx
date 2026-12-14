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

export default async function IdeasList({ params, searchParams }: { params: Promise<{ projectSlug: string }>; searchParams?: Promise<{ modo?: string; etapa?: string }> }) {
  const { projectSlug } = await params;
  const q = (await searchParams) ?? {};
  const modo = q.modo === 'ia' || q.modo === 'grabado' ? q.modo : 'all';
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
      <header className="rr-page-head px-4 pt-6 md:px-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <nav aria-label="Ruta del proyecto" className="text-xs text-blanco-60"><Link href={`/${projectSlug}`} className="hover:text-blanco">{project.name}</Link><span aria-hidden="true"> / </span><span aria-current="page">Piezas</span></nav>
            <h1 className="rr-titulo mt-1">Piezas <span className="rr-titulo-cuenta">{ideas.length}</span></h1>
          </div>
          {veredicto.puedeEscribir && (
            <Link href={`/${projectSlug}/ideas/nueva`} className="rr-btn-primario min-h-[44px]">+ Nueva pieza</Link>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 md:px-10">
        <div className="rr-ideas-board"><IdeasBoard ideas={ideas} projectSlug={projectSlug} role={veredicto.rol} inicial={{ modo, etapa: q.etapa }} /></div>
      </div>
    </main>
  );
}
