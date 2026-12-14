import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data';

const ETAPAS = [
  { nombre: 'Preparar', descripcion: 'Define el rumbo y decide en equipo qué se presenta al cliente.', links: [
    ['Estrategia', 'estrategia'], ['Calendario y avance', 'roadmap'], ['Votación interna', 'ideas/en-votacion'],
  ] },
  { nombre: 'Producir', descripcion: 'Organiza el rodaje, los archivos y la edición.', links: [
    ['Seguimiento de producción', 'produccion'], ['Archivos de Estudio', 'material'], ['RR Imagen', 'editar/foto'], ['RR Motion', 'editar/video'],
  ] },
  { nombre: 'Entregar', descripcion: 'Revisa la salida y el rendimiento de las piezas ya publicadas.', links: [
    ['Publicaciones y pauta', 'publicaciones'], ['Métricas', 'metricas'],
  ] },
] as const;

export default async function Operacion({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  return <main className="rr-desk"><div className="rr-desk-inner">
    <header className="rr-desk-hero"><p className="rr-desk-eyebrow">{project.name} · Trabajo interno</p><h1>Operación</h1><p>Las herramientas del equipo, organizadas por el momento en que se usan.</p></header>
    <div className="rr-ops-grid">
      {ETAPAS.map(etapa => <section key={etapa.nombre} className="rr-ops-card">
        <h2>{etapa.nombre}</h2><p>{etapa.descripcion}</p>
        <ul>{etapa.links.map(([etiqueta, ruta]) => <li key={ruta}><Link href={`/${projectSlug}/${ruta}`} target={ruta.startsWith('editar/') ? '_blank' : undefined} rel={ruta.startsWith('editar/') ? 'noopener noreferrer' : undefined}>{etiqueta}{ruta.startsWith('editar/') && <span className="sr-only"> en otra pestaña</span>}</Link></li>)}</ul>
      </section>)}
    </div>
  </div></main>;
}
