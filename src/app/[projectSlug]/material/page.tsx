import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { MaterialPanel } from '@/components/material-panel';
import { driveDelProyecto, getProject, getProjects } from '@/lib/data';
import { leerEventosMaterial } from '@/lib/material-server';
import { credencialesDriveListas } from '@/lib/drive';
import { rolEnProyecto } from '@/lib/project-guard';
import { esRolEditable, etiquetaDeRol } from '@/lib/role-labels';

export const dynamic = 'force-dynamic';

export async function generateMetadata({ params }: { params: Promise<{ projectSlug: string }> }): Promise<Metadata> {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  const nombre = project?.name ?? 'RR';
  return {
    title: `Material · Drive y edición | ${nombre}`,
    description: `Carpeta de Drive del equipo, acceso a RR Imagen y RR Motion, y entrega con enlace firmado para ${nombre}.`,
  };
}

/**
 * La pantalla de material.
 *
 * Lo que el servidor trae antes de que se pinte nada:
 *
 *   - El cliente de la URL y la lista de TODOS los clientes, para poder avisar
 *     cuando un archivo es de otro.
 *   - El registro de auditoría, para que la pantalla muestre la historia
 *     aunque el navegador no llegue a talking con la API.
 *   - Si las credenciales públicas de Google están puestas. Si no lo están, el
 *     módulo lo dice y trabaja con material de ejemplo: se enseña el
 *     recorrido entero, no una pantalla en blanco.
 *   - El vínculo de ESTE cliente con su carpeta de Drive (`drive_folder_id` /
 *     `drive_shared_drive_id`), para enlazarla y para que el Picker abra dentro
 *     de ella. Si el cliente no la tiene, la pantalla lo dice.
 */
export default async function MaterialPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();

  // Primero el rol: el material y la auditoría son para roles de edición
  // (`PUEDE_EDITAR`). Un cliente de solo lectura no debe ni cargar las
  // credenciales de Drive ni recibir el panel.
  const veredicto = await rolEnProyecto(project.id);
  if (!esRolEditable(veredicto.rol)) {
    return (
      <main className="min-h-screen bg-negro text-blanco">
        <div className="mx-auto max-w-3xl px-5 py-10 md:px-10">
          <Link href={`/${projectSlug}`} className="font-mono text-[10px] text-blanco-50 hover:text-blanco">
            ← VOLVER AL TABLERO
          </Link>
          <div className="mt-8 border-l-4 border-l-mostaza bg-blanco-05 px-4 py-4">
            <p className="mono-label text-mostaza">[MATERIAL · SOLO LECTURA]</p>
            <h1 className="mt-3 font-display text-2xl font-bold text-blanco">Material no disponible para tu rol.</h1>
            <p className="mt-3 text-sm leading-6 text-blanco-70">
              Tu rol en {project.name} es {etiquetaDeRol(veredicto.rol)}. El material, la
              carpeta de Drive y la auditoría solo están disponibles para los roles que
              pueden editar la pieza.
            </p>
          </div>
        </div>
      </main>
    );
  }

  // Se lee del proyecto que ya trajo `getProject` (`select('*')`), no de una
  // consulta aparte: el vínculo es un dato del cliente, no de la pantalla.
  const drive = driveDelProyecto(project);

  const { projects } = await getProjects();
  const clientes = (projects ?? [])
    .map((proyecto: any) => ({
      slug: String(proyecto?.slug ?? ''),
      nombre: String(proyecto?.name ?? proyecto?.slug ?? ''),
    }))
    .filter((cliente) => cliente.slug);

  // El registro se muestra COMPLETO, sin filtrar por cliente: todos los
  // editores ven todo el material, y el registro es la historia de ese
  // material. Filtrarlo escondería justamente lo que el aviso de «archivo de
  // otro cliente» está tratando de enseñar.
  const eventos = await leerEventosMaterial();

  const credenciales = credencialesDriveListas({
    NEXT_PUBLIC_GOOGLE_API_KEY: process.env.NEXT_PUBLIC_GOOGLE_API_KEY,
    NEXT_PUBLIC_GOOGLE_CLIENT_ID: process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID,
  });

  return (
    <main className="min-h-screen bg-negro text-blanco">
      <MaterialPanel
        cliente={projectSlug}
        nombreCliente={project.name}
        clientes={clientes}
        credenciales={credenciales}
        apiKey={process.env.NEXT_PUBLIC_GOOGLE_API_KEY ?? ''}
        clientId={process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? ''}
        carpetaEquipo={process.env.NEXT_PUBLIC_FLOW_DRIVE_FOLDER_URL ?? ''}
        driveFolderId={drive.drive_folder_id}
        sharedDriveId={drive.drive_shared_drive_id}
        eventosIniciales={eventos}
      />
    </main>
  );
}
