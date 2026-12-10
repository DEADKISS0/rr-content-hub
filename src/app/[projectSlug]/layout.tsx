import { notFound } from 'next/navigation';
import { getProject, getClientesDeLaPersona } from '@/lib/data';
import { rolEnProyecto } from '@/lib/project-guard';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { isQaBrand, QA_BRANDS } from '@/lib/strategy/qa-brands';
import { WorkspaceShell } from '@/components/workspace-shell';

export default async function ProjectLayout({ children, params }: { children: React.ReactNode; params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  // El rol se resuelve en el servidor, nunca se pasa fijo. Con `role="owner"`
  // hardcodeado, un cliente de solo lectura veía el botón de crear y lo
  // descubría pulsándolo: la interfaz anunciaba una permiso que el servidor
  // iba a rechazar.
  // Una sola ola: el rol y la lista de clientes no se necesitan entre sí, y
  // antes la segunda cadena esperaba a la primera. Un salto menos en cada
  // página de proyecto.
  const inPreview=!!strategyQaEnvironment()&&isQaBrand(projectSlug);
  const [veredicto, clientes] = await Promise.all([
    rolEnProyecto(project.id),

    // La lista de clientes va aquí, en el servidor, y no se pide desde el
    // navegador: leer `rr_hub_access` con la anon no devuelve nada (el RLS la
    // cerró), así que un selector cliente se pintaría siempre con candados.
    //
    // Y no es solo para pintar: el servidor de `/api/cambiar-cliente` vuelve a
    // comprobar la fila antes de firmar la cookie nueva. Esta lista dice qué se
    // puede pulsar; la fila de la base decide qué se puede abrir.
    inPreview?Promise.all(QA_BRANDS.map(async slug=>{
      const {project:p}=await getProject(slug);
      return p?{id:p.id,slug:p.slug,name:p.name,client_name:p.client_name,brand_primary_color:p.brand_primary_color??null,description:null,rol:'qa'}:null;
    })).then(list=>({abiertos:list.filter(p=>p!==null),cerrados:[],actual:projectSlug})):getClientesDeLaPersona(),
  ]);

  return (
    <WorkspaceShell
      project={project}
      strategyQa={inPreview}
      role={veredicto.rol}
      email={veredicto.email ?? undefined}
      // Misma regla que la API: sin sesión no hay rol propio (`resolverRol`).
      puedeEscribir={veredicto.puedeEscribir}
      clientes={clientes}
    >
      {children}
    </WorkspaceShell>
  );
}
