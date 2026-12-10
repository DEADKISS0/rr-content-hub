import { StrategyPlayground } from '@/components/strategy-playground';
import { logoDeCliente } from '@/lib/logo-cliente';
import { notFound } from 'next/navigation';
import { getIdeas, getPilaresEstrategia, getProject, getVotosDeCambio, getVotosDeVarias } from '@/lib/data';
import { mapaEstrategia } from '@/lib/estrategia-map';
import { StrategyQaProfile } from '@/components/strategy-qa-profile';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { isQaBrand, QA_PRIMARY_BRAND } from '@/lib/strategy/qa-brands';
import { StrategyCanvas } from '@/components/strategy-canvas';
import { workshopEnabled } from '@/lib/strategy-workshop';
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
 *
 * Desde Fase 2 se suman los pilares de `rr_hub_strategy_pillars`, que son lo
 * único del mapa que no se cuenta: los escribió una persona y se leen tal cual.
 * Un cliente sin filas llega con la lista vacía y el mapa dice «sin pilares
 * cargados»; no se genera ninguno.
 */
export default async function EstrategiaPage({ params, searchParams }: { params: Promise<{ projectSlug: string }>;searchParams:Promise<{modo?:string}> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  if (strategyQaEnvironment()&&isQaBrand(projectSlug)&&(await searchParams).modo==='ejemplo')return <StrategyPlayground/>;
  if (strategyQaEnvironment() && isQaBrand(projectSlug)) return <StrategyQaProfile key={projectSlug} clientAvailable={projectSlug===QA_PRIMARY_BRAND} slug={projectSlug} brandName={project.name} brandLogo={logoDeCliente(projectSlug) ?? logoDeCliente("pesquera") ?? undefined} />;
  if (workshopEnabled(process.env, projectSlug)) return <StrategyCanvas key={projectSlug} projectSlug={projectSlug} brandName={project.name} brandLogo={logoDeCliente(projectSlug) ?? undefined} />;

  const ideas = await getIdeas(project.id);
  // En una sola consulta por bloque, no una por pieza: el mapa se abre con el
  // banco entero y pedir el conteo pieza por pieza son decenas de viajes.
  const [votos, votosDeCambio, pilares] = await Promise.all([
    getVotosDeVarias(ideas.map((idea) => idea.id)),
    getVotosDeCambio(project.id),
    getPilaresEstrategia(project.id),
  ]);

  return (
    <EstrategiaMapa
      proyecto={project.name}
      mapa={mapaEstrategia(ideas, votos, votosDeCambio)}
      pilares={pilares}
    />
  );
}
