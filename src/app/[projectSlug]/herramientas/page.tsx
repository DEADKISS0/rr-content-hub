import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data';
import { ETAPAS, HERRAMIENTAS } from '@/lib/herramientas';

export default async function Herramientas({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  return (
    <main className="rr-ideas min-h-screen bg-negro">
      <header className="rr-page-head px-4 pt-6 md:px-10">
        <div className="mx-auto max-w-7xl">
          <p className="text-xs text-blanco-60">{project.name} / Herramientas</p>
          <h1 className="rr-titulo mt-1">Herramientas <span className="rr-titulo-cuenta">{HERRAMIENTAS.length}</span></h1>
          <p className="mt-2 max-w-xl text-sm text-blanco-70">Las skills y herramientas de IA del equipo, cada una con su acceso.</p>
        </div>
      </header>
      <div className="mx-auto max-w-7xl space-y-8 px-4 py-6 md:px-10">
        {ETAPAS.map((etapa) => {
          const lista = HERRAMIENTAS.filter((h) => h.etapa === etapa.key);
          if (lista.length === 0) return null;
          return (
            <section key={etapa.key} aria-label={etapa.label}>
              <h2 className="mb-3 font-display text-lg font-bold text-blanco">{etapa.label}</h2>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {lista.map((h) => {
                  const interna = h.url && !h.url.startsWith('http');
                  const href = interna ? `/${projectSlug}/${h.url}` : h.url;
                  return (
                    <article key={h.nombre} className="rr-card cascade p-4">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-blanco">{h.nombre}</h3>
                        <span className="rr-pill-suave">{h.donde === 'local' ? 'En el computador' : 'Web'}</span>
                      </div>
                      <p className="mt-2 text-sm leading-6 text-blanco-70">{h.para}</p>
                      <div className="mt-4">
                        {href ? (
                          interna ? (
                            <Link href={href} className="rr-btn-primario">Abrir</Link>
                          ) : (
                            <a href={href} target="_blank" rel="noopener noreferrer" className="rr-btn-primario">Abrir dashboard ↗</a>
                          )
                        ) : (
                          <span className="rr-pill-suave">Por conectar</span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </main>
  );
}
