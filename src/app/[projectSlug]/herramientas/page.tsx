import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getProject } from '@/lib/data';
import { ETAPAS, HERRAMIENTAS } from '@/lib/herramientas';

/** El recorrido de una pieza, para ubicar cada herramienta en su paso. */
const RECORRIDO = ['Idea', 'Guion', 'Se graba o con IA', 'Edición', 'Publicación'];

export default async function Herramientas({ params }: { params: Promise<{ projectSlug: string }> }) {
  const { projectSlug } = await params;
  const { project } = await getProject(projectSlug);
  if (!project) notFound();
  return (
    <main className="rr-pagina min-h-screen bg-negro">
      <header className="rr-page-head">
        <p className="rr-miga">{project.name} / Herramientas</p>
        <h1 className="rr-titulo">Herramientas</h1>
        <p className="rr-bajada">Las herramientas con las que el equipo produce cada pieza, y cómo se usan.</p>
        <ol className="rr-recorrido" aria-label="Recorrido de una pieza">
          {RECORRIDO.map((paso, i) => (
            <li key={paso}><span>{i + 1}</span>{paso}</li>
          ))}
        </ol>
      </header>
      {ETAPAS.map((etapa) => {
        const lista = HERRAMIENTAS.filter((h) => h.etapa === etapa.key);
        if (lista.length === 0) return null;
        return (
          <section key={etapa.key} aria-labelledby={`etapa-${etapa.key}`} className="rr-bloque">
            <div className="rr-bloque-head">
              <h2 id={`etapa-${etapa.key}`}>{etapa.label}</h2>
              <p>{etapa.ayuda}</p>
            </div>
            <div className="rr-grid-herramientas">
              {lista.map((h) => {
                const interna = !!h.url && !h.url.startsWith('http');
                const href = h.url ? (interna ? `/${projectSlug}/${h.url}` : h.url) : '';
                return (
                  <article key={h.nombre} className="rr-herramienta">
                    <div className="rr-herramienta-top">
                      <span className="rr-herramienta-icono" aria-hidden>{h.icono}</span>
                      <div className="min-w-0">
                        <h3>{h.nombre}</h3>
                        <p className="rr-herramienta-que">{h.que}</p>
                      </div>
                    </div>
                    <p className="rr-herramienta-para">{h.para}</p>
                    <ol className="rr-pasos">
                      {h.pasos.map((p) => <li key={p}>{p}</li>)}
                    </ol>
                    <div className="rr-herramienta-pie">
                      {href ? (
                        interna ? (
                          <Link href={href} className="rr-btn-primario">Abrir {h.nombre}</Link>
                        ) : (
                          <a href={href} target="_blank" rel="noopener noreferrer" className="rr-btn-primario">Abrir {h.nombre} ↗</a>
                        )
                      ) : (
                        <span className="rr-pill-suave">En preparación</span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </main>
  );
}
