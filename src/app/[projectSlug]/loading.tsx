/**
 * Carga del proyecto (Auditoría 2, A4). Antes era un bloque genérico; ahora
 * tiene la forma del tablero (título, chips, cinco fases y lista), así que al
 * llegar el contenido nada salta de sitio.
 */
export default function Loading() {
  const bloque = 'shimmer block';
  return (
    <div aria-busy="true" aria-label="Cargando" className="mx-auto max-w-[1440px] px-5 py-8 md:px-10 md:py-12">
      <div className={`${bloque} h-3 w-40`} />
      <div className={`${bloque} mt-4 h-14 w-3/4 max-w-xl md:h-24`} />
      <div className={`${bloque} mt-6 h-4 w-full max-w-2xl`} />
      <div className="mt-6 flex flex-wrap gap-2">
        {[28, 36, 40, 44].map((w) => <div key={w} className={`${bloque} h-8`} style={{ width: `${w * 4}px` }} />)}
      </div>
      <div className="mt-10 grid gap-px border border-blanco-10 md:grid-cols-5">
        {[0, 1, 2, 3, 4].map((i) => <div key={i} className={`${bloque} h-28`} />)}
      </div>
      <div className="mt-6 space-y-px border border-blanco-10">
        {[0, 1, 2, 3].map((i) => <div key={i} className={`${bloque} h-16`} />)}
      </div>
    </div>
  );
}
