import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getAssets, getIdeas, getProject } from '@/lib/data';
import { RREditorPage, type PiezaParaEditar } from '@/components/rr-editor-page';

/**
 * El apartado de edición, por cliente: `/<slug>/editar/foto` y `/<slug>/editar/video`.
 *
 * Pedido literal de Santiago: «necesito que regreses el apartado de poder editar
 * fotos y videos al content hub, el rr image y rr motion». No había nada que
 * restaurar —no existía `public/editors` ni estas rutas—, así que se monta sobre
 * el editor que ya está verificado dentro de la ficha (`EditorEmbebido`), sin
 * otro editor nuevo y sin tocar la CSP.
 *
 * Dos cosas se resuelven aquí y no en el navegador:
 *
 * 1. El modo. Solo `foto` y `video` existen; cualquier otra cosa en la URL es un
 *    404 en vez de una pantalla del editor sin archivo que editar.
 * 2. La versión. La etiqueta (`v1`, `v2`…) se cuenta contra los assets REALES de
 *    la pieza y su etapa, igual que en la ficha. Contarla en el navegador daría
 *    `v1` en cada sesión y el historial diría dos veces lo mismo.
 */

/** La etapa con la que quedan registradas las versiones que salen de aquí. */
const ETAPA = 'edit_v1';

const ROTULO: Record<string, string> = { foto: 'RR IMAGEN', video: 'RR MOTION' };

export async function generateMetadata({ params }: { params: Promise<{ projectSlug: string; modo: string }> }): Promise<Metadata> {
  const { projectSlug, modo } = await params;
  const { project } = await getProject(projectSlug);
  const nombre = ROTULO[modo] ?? 'Edición';
  return {
    title: `${nombre} · ${project?.name ?? 'RR Content Hub'} | RR Content Hub`,
    description: `${nombre}: editar una foto o un video y guardarlo como versión nueva de una pieza.`,
  };
}

export default async function EditarPorCliente({
  params,
  searchParams,
}: {
  params: Promise<{ projectSlug: string; modo: string }>;
  searchParams: Promise<{ [clave: string]: string | string[] | undefined }>;
}) {
  const { projectSlug, modo } = await params;
  // Solo dos modos. Un `modo` libre en la URL no revienta: pintaría el editor
  // del tipo equivocado, y encima con una ruta que nadie pidió.
  if (modo !== 'foto' && modo !== 'video') notFound();

  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  const ideas = await getIdeas(project.id);
  const piezas: PiezaParaEditar[] = ideas.map((idea) => ({ id: idea.id, code: idea.code, title: idea.title }));

  // La pieza llega por la URL (`?pieza=<id>`) y se busca en la lista del
  // cliente. Buscarla aquí es lo que impide editar una pieza de otro cliente:
  // un id ajeno simplemente no está en esta lista.
  const pedida = (await searchParams).pieza;
  const pieza = typeof pedida === 'string' && pedida ? piezas.find((candidata) => candidata.id === pedida) ?? null : null;
  if (pedida && !pieza) notFound();

  const numeroVersion = pieza
    ? (await getAssets(pieza.id)).filter((asset) => asset.stage === ETAPA).length + 1
    : 1;

  return (
    <RREditorPage
      // La pieza cambia por navegación; sin `key` el editor abierto seguiría
      // apuntando al archivo de la pieza anterior.
      key={pieza?.id ?? 'sin-pieza'}
      modo={modo}
      projectSlug={projectSlug}
      projectName={project.name}
      etapa={ETAPA}
      numeroVersion={numeroVersion}
      pieza={pieza}
      piezas={piezas}
    />
  );
}
