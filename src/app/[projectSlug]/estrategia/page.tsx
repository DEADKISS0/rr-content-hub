import { StrategyCanvas } from '@/components/strategy-canvas';
import Link from 'next/link';
import { strategyLiveAccess,strategyAuthorizedBrands } from '@/lib/strategy/live-context';
import { strategyLiveEnabled } from '@/lib/strategy/live-policy';
import { notFound } from 'next/navigation';
import { getIdeas, getPilaresEstrategia, getProject, getVotosDeCambio, getVotosDeVarias } from '@/lib/data';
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
 *
 * Desde Fase 2 se suman los pilares de `rr_hub_strategy_pillars`, que son lo
 * único del mapa que no se cuenta: los escribió una persona y se leen tal cual.
 * Un cliente sin filas llega con la lista vacía y el mapa dice «sin pilares
 * cargados»; no se genera ninguno.
 */
export default async function EstrategiaPage({ params,searchParams }: { params: Promise<{ projectSlug: string }>;searchParams:Promise<{acceso?:string}> }) {
  const { projectSlug } = await params;
  if(strategyLiveEnabled(projectSlug)){
    const access=await strategyLiveAccess(projectSlug);
    if(access.kind==='ok'){
      const brands=await strategyAuthorizedBrands(access);
      return <StrategyCanvas projectSlug={projectSlug} brandName={access.brandName} showPesqueraTemplate={false}
        profileControls={<div className="sc-profile">
          {brands.length>1&&<details className="sc-tools">
            <summary className="sc-tool">Cambiar marca</summary>
            <div>{brands.map(b=><Link className="sc-tool" key={b.slug} href={`/${b.slug}/estrategia`} aria-current={b.slug===projectSlug?'page':undefined}>{b.name}</Link>)}</div>
          </details>}
          <form action="/api/strategy-auth" method="post"><input type="hidden" name="marca" value={projectSlug}/><button className="sc-tool" name="action" value="signout">Cerrar sesión de Estrategia</button></form>
        </div>}/>;
    }
    const {acceso}=await searchParams;
    return <section className="mx-auto max-w-2xl px-5 py-10">
      <p className="eyebrow">RR CONTENT HUB / ESTRATEGIA</p>
      <h1 className="mt-2 text-3xl font-semibold">Abre la estrategia de tu marca</h1>
      {access.kind==='unavailable'?<p className="mt-3" role="alert">No se pudo comprobar el acceso. Intenta recargar.</p>:<>
        {access.kind==='denied'?<p className="mt-3" role="status">Tu cuenta no tiene acceso a esta marca. Puedes probar con el correo autorizado.</p>:
          <p className="mt-3">Verifica tu correo para abrir el mapa y sus datos guardados.</p>}
        {acceso==='error'&&<p className="mt-3" role="alert">No pudimos verificar la sesión de Google. Vuelve a intentarlo.</p>}
        <form action="/api/strategy-auth" method="post"><input type="hidden" name="marca" value={projectSlug}/><button className="mt-5 min-h-11 border border-blanco-40 px-3" name="action" value="google">Continuar con Google</button></form>
      </>}
    </section>;
  }
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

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
