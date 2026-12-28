import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data';
import { rolEnProyecto } from '@/lib/project-guard';
import { Icon } from '@/components/ui/icons';
import { capacidadesDeRol, etiquetaDeRol } from '@/lib/role-labels';

export default async function PerfilPage({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  const v = await rolEnProyecto(project.id);
  const permisos = capacidadesDeRol(v.rol);

  return (
    <main className="mx-auto max-w-3xl px-5 py-10 md:px-10">
      <header className="border-b border-blanco-20 pb-5">
        <Link href={`/${projectSlug}`} className="font-mono text-[10px] text-blanco-50 hover:text-blanco">
          ← VOLVER AL TABLERO
        </Link>
        <h1 className="mt-4 font-display text-3xl font-bold text-blanco">Tu perfil</h1>
      </header>

      {!v.email ? (
        <div className="mt-8 border-l-4 border-l-mostaza bg-blanco-05 px-4 py-4">
          <p className="text-sm leading-6 text-blanco-80">
            Estás mirando el hub sin sesión. Puedes leer todo; crear y mover piezas necesita
            una fila de acceso en este cliente, y eso te lo da Dirección.
          </p>
          <p className="mt-4 text-sm leading-6 text-blanco-60">
            Ya no hay una pantalla de entrada: el hub se abre sin código. Si te hace falta
            escribir, pídeselo a Dirección y que te lo den en tu cliente.
          </p>
        </div>
      ) : (
        <>
          <dl className="mt-8 grid gap-px border border-blanco-20 bg-blanco-20 sm:grid-cols-2">
            <div className="bg-negro px-4 py-3">
              <dt className="mono-label text-blanco-50">// CORREO</dt>
              <dd className="mt-1 break-all font-mono text-sm text-blanco">{v.email}</dd>
            </div>
            <div className="bg-negro px-4 py-3">
              <dt className="mono-label text-blanco-50">// ROL EN {project.name.toUpperCase()}</dt>
              <dd className="mt-1 font-mono text-sm text-orquidea">{etiquetaDeRol(v.rol)}</dd>
            </div>
          </dl>

          <section className="mt-8">
            <h2 className="font-mono text-[10px] text-blanco-50">// QUÉ PUEDES HACER AQUÍ</h2>
            {permisos.length ? (
              <ul className="mt-3 space-y-2">
                {permisos.map((permiso) => (
                  <li key={permiso} className="flex items-center gap-2 font-mono text-xs text-blanco-70">
                    <span className="inline-block h-2 w-2 bg-orquidea" aria-hidden />
                    {permiso}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-3 border-l-2 border-mostaza bg-blanco-05 px-4 py-3 text-sm leading-6 text-blanco-70">
                Todavía no tienes un rol asignado en este proyecto. Pídeselo a Dirección y te lo activan.
              </p>
            )}
          </section>
        </>
      )}
    </main>
  );
}
