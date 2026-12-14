import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DEMO_MODE } from '@/lib/demo-mode';
import { getIdeas, getProject } from '@/lib/data';
import { esEsperaDelCliente, statusMeta, type WorkflowStatus } from '@/lib/flow';
import { RevisionPrueba } from '@/components/revision-prueba';
import { RRBrand } from '@/components/rr-brand';
import { SelectorTema } from '@/components/selector-tema';
import { rolEnProyecto } from '@/lib/project-guard';

export const metadata = { title: 'Revisión del cliente · RR Content Hub', robots: { index: false, follow: false } };

export default async function RevisionCliente({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  const volver = `/${projectSlug}`;
  if (DEMO_MODE) return <RevisionPrueba nombreProyecto={project.name} volver={volver} />;

  // La lista no concede permisos. Las decisiones siguen en la ficha original
  // y se validan allí, según la identidad y el estado de la pieza.
  const [acceso, todas] = await Promise.all([rolEnProyecto(project.id), getIdeas(project.id)]);
  const pendientes = todas.filter((p) => esEsperaDelCliente(p.status));
  return <main className="rr-review-room"><div className="rr-review-frame">
    <header className="rr-review-top">
      <div><RRBrand size="small" /><span className="rr-review-identity"><strong>{project.name}</strong><small>Revisión de contenido</small></span></div>
      <div className="rr-review-top-tools">{acceso.via === 'session' && !['sin_rol', 'client_approver', 'client_viewer'].includes(acceso.rol) && <Link href={volver}>Mesa del equipo</Link>}<SelectorTema compacto /></div>
    </header>
    <div className="rr-review-intro">
      <div><p className="rr-inbox-kicker">ESPACIO DEL CLIENTE</p><h1>Por revisar</h1><p>Abre la pieza para ver su material y revisar la versión que te enviaron.</p></div>
      <span className="rr-review-count">{pendientes.length} {pendientes.length === 1 ? 'pendiente' : 'pendientes'}</span>
    </div>
    <details className="rr-review-help">
      <summary>Cómo se usa</summary>
      <p>Abre la pieza y revisa la versión. La ficha completa muestra el material y las decisiones que permite tu acceso.</p>
    </details>
    {!acceso.puedeAprobar && <p className="rr-preview-band">Vista de consulta. Para aprobar, necesitas un perfil con permiso en este proyecto.</p>}
    {pendientes.length ? <div className="rr-ops-grid" role="list" aria-label="Piezas enviadas para revisión">
      {pendientes.map(p => <article key={p.id} className="rr-ops-card rr-review-item" role="listitem">
        <p className="rr-inbox-kicker">{p.code} · {statusMeta(p.status as WorkflowStatus).label}</p>
        <h2>{p.title}</h2>
        <p>{p.description?.split('\n')[0] || 'Consulta el material en la ficha.'}</p>
        <Link className="rr-back-link" href={`${volver}/ideas/${p.id}`} aria-label={`Revisar ${p.title}`}>Abrir versión para revisar</Link>
      </article>)}
    </div> : <p className="rr-preview-band">Ninguna pieza espera aprobación del cliente en este momento.</p>}
  </div></main>;
}
