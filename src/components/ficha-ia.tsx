import type { FichaIa } from '@/lib/data';

/**
 * 2026-12-14, Santiago: «diferenciación desde el comienzo entre contenido que se
 * va a grabar y contenido que se va a generar con inteligencia artificial».
 *
 * Esta es la carcasa: dice cómo se produce la pieza y deja a la vista los cinco
 * huecos de la ficha de IA (análisis de la referencia, guion y los tres prompts
 * para Google Flow, separados para variar solo el fondo, solo el personaje o
 * solo el texto). El análisis y los prompts los genera el flujo que se diseña en
 * el canal Redes RR Aliados; cuando lleguen, se pintan aquí sin tocar nada más.
 */
const HUECOS: { key: keyof FichaIa; titulo: string; ayuda: string }[] = [
  { key: 'analisis', titulo: 'Análisis de la referencia', ayuda: 'Qué pasa en el video, escena por escena.' },
  { key: 'guion', titulo: 'Guion', ayuda: 'Lo que se dice y se ve, listo para producir.' },
  { key: 'prompt_fondo', titulo: 'Prompt · fondo', ayuda: 'Para variar solo el escenario.' },
  { key: 'prompt_personaje', titulo: 'Prompt · personaje', ayuda: 'Para variar solo quién aparece.' },
  { key: 'prompt_texto', titulo: 'Prompt · texto', ayuda: 'Para variar solo el texto en pantalla.' },
];

export function FichaProduccion({
  modo,
  ficha,
  referencias,
}: {
  modo: 'grabado' | 'ia';
  ficha?: FichaIa;
  referencias: string[];
}) {
  const conIa = modo === 'ia';
  return (
    <section className="rr-ficha-ia anim-rise mb-8" aria-labelledby="ficha-produccion">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="ficha-produccion" className="font-display text-xl font-bold text-blanco">Cómo se produce</h2>
        <div className="rr-segmento" role="group" aria-label="Tipo de producción">
          <span aria-current={!conIa ? 'true' : undefined}>🎥 Se graba</span>
          <span aria-current={conIa ? 'true' : undefined}>✨ Con IA</span>
        </div>
      </header>
      {conIa ? (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {HUECOS.map((h) => {
            const valor = ficha?.[h.key] ?? '';
            return (
              <article key={h.key} className={`rr-hueco ${h.key === 'analisis' || h.key === 'guion' ? 'md:col-span-2' : ''}`}>
                <h3 className="font-display text-sm font-bold text-blanco">{h.titulo}</h3>
                {valor ? (
                  <pre className="mt-2 whitespace-pre-wrap font-sans text-sm leading-6 text-blanco-80">{valor}</pre>
                ) : (
                  <p className="mt-1 text-sm text-blanco-50">{h.ayuda} Pendiente.</p>
                )}
              </article>
            );
          })}
        </div>
      ) : (
        <p className="mt-3 text-sm leading-6 text-blanco-60">
          Se graba con el equipo: guion, rodaje, crudo a Drive y edición.
          {referencias.length > 0 ? ` ${referencias.length} referencia${referencias.length === 1 ? '' : 's'} cargada${referencias.length === 1 ? '' : 's'}.` : ''}
        </p>
      )}
    </section>
  );
}
