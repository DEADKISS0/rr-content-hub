import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { getIdeas, getProject, getVotosDeVarias, getResponsables } from '@/lib/data';
import { rolEnProyecto } from '@/lib/project-guard';
import { ProjectDashboard } from '@/components/project-dashboard';

export async function generateMetadata({ params }: { params: Promise<{ projectSlug: string }> }): Promise<Metadata> {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) return { title: 'Proyecto no encontrado | RR Content Hub' };
  return {
    title: `${project.name} | RR Content Hub`,
    description: `Dashboard de ${project.name} en RR Content Hub`,
  };
}

export default async function ProjectDashboardPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  const ideas = await getIdeas(project.id);

  /*
   * MEDIDO 2026-10-01: 19 ideas de Wundeer carrying `voting` con CERO votos, de
   * las 18 personas con acceso 14 sin haber votado nunca, y el botón de votar
   * vivía solo dentro de la ficha. Cero menciones de "votar" en el tablero, en
   * el banco y en aprobaciones. El sistema funcionaba y nadie lo tocaba.
   *
   * Para que el botón de la tarjeta pueda decir "faltan 2 de 3" hace falta el
   * conteo al pintar. Y para no hacer 19 consultas, se piden todas en una: solo
   * las que están en `voting`, que son las únicas con botón.
   */
  const enVotacion = ideas.filter((idea) => idea.status === 'voting').map((idea) => idea.id);

  /*
   * MEDIDO 2026-10-05: el panel de bloqueos mostraba iniciales («C») y códigos
   * («O6»), no nombres. Con 21 personas con acceso, eso no le dice a nadie a quién
   * hay que empujar. Los nombres se resuelven en UNA consulta aparte y viajan como
   * `Map` id → nombre; el componente decide cómo abreviarlos.
   */
  // Una sola ola: el conteo y los responsables solo necesitan `ideas`.
  const [conteos, responsables] = await Promise.all([
    getVotosDeVarias(enVotacion),
    getResponsables(ideas),
  ]);

  const conVotos = ideas.map((idea) => ({
    ...idea,
    aFavor: conteos[idea.id]?.aFavor ?? 0,
    enContra: conteos[idea.id]?.enContra ?? 0,
  }));

  // EL ROL NO SE INVENTA AQUÍ (2026-10-04).
  //
  // Antes: `access?.role_in_project ?? 'owner'`. Sin sesión `access` es null y
  // el `?? 'owner'` le regalaba el rol más alto a quien no había entrado: la
  // página se abría y enseñaba los botones de escribir, que el servidor luego
  // rechazaba. Después el default pasó a `client_viewer` y luego volvió a
  // `owner` con el «acceso libre»: tres historias distintas de la del servidor.
  //
  // Ahora hay UN resolvedor para la página, la API y los votos: `rolEnProyecto`
  // (`project-guard.ts`). Sin cookie devuelve `client_viewer` (solo lectura),
  // con cookie sin fila devuelve `sin_rol` (ningún permiso) y con fila devuelve
  // `role_in_project`. La pantalla dice lo que el servidor va a hacer, porque
  // lee la misma respuesta.
  const veredicto = await rolEnProyecto(project.id);

  return (
    <ProjectDashboard
      project={project}
      projectSlug={projectSlug}
      ideas={conVotos}
      role={veredicto.rol}
      responsables={responsables}
    />
  );
}