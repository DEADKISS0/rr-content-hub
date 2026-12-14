import Link from 'next/link';
import { DEMO_MODE } from '@/lib/demo-mode';
import { planPublicacionDe } from '@/lib/social-planning';
import { ProjectMap, type BoardIdea } from '@/components/project-map';
import { Icon } from '@/components/ui/icons';
import { ROLE_LABEL, esTerminal, type RoleKey } from '@/lib/flow';
import { contarEsperas } from '@/lib/esperas';
import { resumenProyecto, seccionesProyecto } from '@/lib/resumen-proyecto';
import { agruparPorPersona } from '@/lib/quien-tiene-la-pelota';

type Project = { name: string; client_name: string; description?: string | null };

export function ProjectDashboard({ project, projectSlug, ideas, role, responsables }: {
  project: Project; projectSlug: string; ideas: BoardIdea[]; role: string;
  responsables?: Map<string, string | null>;
}) {
  const { esperandoCliente, esperandoEquipo } = contarEsperas(ideas, esTerminal);
  const nombreRol = ROLE_LABEL[role as RoleKey] ?? (role === 'sin_rol' ? 'Vista de consulta' : role.replaceAll('_', ' '));
  const resumen = resumenProyecto(project.description);
  // MEDIDO 2026-12-14: la ficha completa trae notas internas y el hub abre sin
  // sesión. Solo la ve alguien del equipo con rol en el proyecto.
  const esEquipo = !['sin_rol', 'client_approver', 'client_viewer'].includes(role);
  const grupos = [
    { nombre: 'Por parte del cliente', piezas: esperandoCliente },
    { nombre: 'Por parte del equipo', piezas: esperandoEquipo },
  ];
  const enRevision = esperandoCliente.length + esperandoEquipo.length;
  const base = '/' + projectSlug;
  return (
    <main className="rr-desk">
      <div className="rr-desk-inner">
        <header className="rr-desk-hero">
          <p className="rr-desk-eyebrow">ESPACIO DE TRABAJO · {nombreRol}</p>
          <h1>{project.name}</h1>
          <p>{resumen || 'Organiza las piezas, resuelve las revisiones y prepara los archivos en un solo lugar.'}</p>
          {esEquipo && seccionesProyecto(project.description) > 1 && (
            <details className="rr-desk-notes">
              <summary>Ficha del proyecto</summary>
              <p className="whitespace-pre-line">{project.description}</p>
            </details>
          )}
        </header>

        <div className="rr-view-paths"><span>Mesa del equipo</span><Link href={`/revision-cliente/${projectSlug}`}>{DEMO_MODE ? "Probar vista del cliente" : "Vista del cliente"}</Link>{planPublicacionDe(projectSlug) && <Link href={`/${projectSlug}/redes`}>Plan de publicación</Link>}</div>

        <div className="rr-desk-body">
          <section aria-labelledby="rr-workspaces-heading">
            <h2 id="rr-workspaces-heading" className="rr-desk-label">Tu mesa de trabajo</h2>
            <div className="rr-desk-tiles">
              <Link href={base + '/ideas'} className="rr-desk-tile" data-tone="ideas">
                <span className="rr-desk-tile-icon"><Icon name="pieces" size={22} /></span>
                <div><strong>Piezas</strong><span>Ideas, guiones y entregas.</span></div>
                <span className="rr-desk-number">{ideas.length}</span>
              </Link>
              <Link href={base + '/aprobaciones'} className="rr-desk-tile" data-tone="review">
                <span className="rr-desk-tile-icon"><Icon name="decisions" size={22} /></span>
                <div><strong>Revisiones</strong><span>Lo que necesita una decisión.</span></div>
                <span className="rr-desk-number">{enRevision}</span>
              </Link>
              <Link href={base + '/material'} className="rr-desk-tile" data-tone="studio">
                <span className="rr-desk-tile-icon"><Icon name="folder" size={22} /></span>
                <div><strong>Estudio</strong><span>Archivos, edición y entrega.</span></div>
                <span className="rr-desk-number" aria-hidden="true"><Icon name="arrow" size={16} /></span>
              </Link>
            </div>
          </section>

          <aside className="rr-desk-inbox" aria-labelledby="rr-inbox-heading">
            <p className="rr-inbox-kicker">VISTA RÁPIDA</p>
            <h2 id="rr-inbox-heading">Quién tiene el turno</h2>
            {enRevision === 0 ? (
              <p className="rr-inbox-empty">No hay piezas esperando una respuesta.</p>
            ) : grupos.filter(({ piezas }) => piezas.length).map(({ nombre, piezas }) => (
              <details key={nombre} className="rr-inbox-group" open={enRevision <= 4}>
                <summary><span>{nombre}</span><strong>{piezas.length}</strong></summary>
                <ul>
                  {agruparPorPersona(piezas, responsables ?? new Map<string, string | null>()).map(persona => (
                    <li key={persona.nombre}><strong>{persona.nombre}</strong><span>{persona.piezas.join(' · ')}</span></li>
                  ))}
                </ul>
              </details>
            ))}
            {enRevision > 0 && <Link className="rr-inbox-link" href={base + '/aprobaciones'}>Ver cola de revisiones</Link>}
          </aside>
        </div>

        <details className="rr-desk-map">
          <summary><span><strong>Mapa de producción</strong><small>Consulta todas las etapas, filtros y responsables.</small></span><Icon name="chevron" size={16} /></summary>
          <ProjectMap ideas={ideas} projectSlug={projectSlug} role={role} />
        </details>
      </div>
    </main>
  );
}
