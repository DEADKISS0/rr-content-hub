import { notFound } from 'next/navigation';
import { getIdeas, getProject, getVotosDeCambio, getVotosDeVarias } from '@/lib/data';
import { mapaEstrategia } from '@/lib/estrategia-map';
import { EstrategiaMapa } from '@/components/estrategia-map';

/**
 * El mapa estratégico del cliente que se está mirando.
 *
 * Se resuelve por el slug de la URL, igual que el resto de las pantallas del
 * workspace, y un slug que no existe da 404: nunca se pinta el mapa de otro
 * cliente, que fue el bug de `/candilejas/roadmap` (servía el plan de Wundeer).
 *
 * Los datos son los reales del hub —`getIdeas`, `getVotosDeVarias` y
 * `getVotosDeCambio`—, no una muestra inventada: la pantalla dice lo que hay hoy
 * en la base de este cliente. Si está en cero, está en cero.
 */
export default async function EstrategiaPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  const ideas = await getIdeas(project.id);
  // En una sola consulta por bloque, no una por pieza: el mapa se abre con el
  // banco entero y pedir el conteo pieza por pieza son decenas de viajes.
  const [votos, votosDeCambio] = await Promise.all([
    getVotosDeVarias(ideas.map((idea) => idea.id)),
    getVotosDeCambio(project.id),
  ]);

  return <EstrategiaMapa proyecto={project.name} mapa={mapaEstrategia(ideas, votos, votosDeCambio)} />;
}
