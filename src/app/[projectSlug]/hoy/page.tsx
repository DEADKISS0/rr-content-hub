import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getIdeas, getProject } from '@/lib/data';
import { VistaHoy } from '@/components/vista-hoy';

export async function generateMetadata({ params }: { params: Promise<{ projectSlug: string }> }): Promise<Metadata> {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  return { title: project ? `Hoy · ${project.name} | RR Content Hub` : 'Proyecto no encontrado | RR Content Hub' };
}

export default async function HoyPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project, access } = await getProject(projectSlug);
  if (!project) notFound();
  const ideas = await getIdeas(project.id);
  // Mismo modelo abierto que el tablero: sin fila en `rr_hub_access`, owner.
  const rol = access?.role_in_project ?? 'owner';
  return <VistaHoy ideas={ideas} projectSlug={projectSlug} projectName={project.name} role={rol} />;
}
