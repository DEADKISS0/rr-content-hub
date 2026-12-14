import { notFound, redirect } from 'next/navigation';
import { driveDelProyecto, getIdea, getProject } from '@/lib/data';

export const dynamic = 'force-dynamic';

/**
 * Abre RR Motion con el contexto de la pieza.
 *
 * Santiago, 2026-12-14: lo que se edita tiene que volver fácil a la pieza y al
 * Drive. Con `?pieza=<id>` el editor recibe la pieza, el cliente, el título y la
 * carpeta de Drive; `public/editors/rr-puente.js` lee eso y muestra la barra
 * para subir lo exportado o abrir la carpeta. Sin pieza abre el editor solo.
 */
export default async function EditarVideoPage({ params, searchParams }: { params: Promise<{ projectSlug: string }>; searchParams?: Promise<{ pieza?: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  const piezaId = ((await searchParams)?.pieza ?? '').slice(0, 64);
  const idea = piezaId ? await getIdea(project.id, piezaId) : null;
  if (!idea) redirect('/editors/rr-motion/index.html');

  const q = new URLSearchParams({ pieza: idea.id, cliente: projectSlug, titulo: idea.title ?? '' });
  const drive = driveDelProyecto(project).drive_folder_id;
  if (drive) q.set('drive', drive);
  redirect(`/editors/rr-motion/index.html?${q.toString()}`);
}
