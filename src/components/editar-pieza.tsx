import Link from 'next/link';

/**
 * Editar la pieza con las herramientas de RR, sin perderla de vista.
 *
 * Santiago, 2026-12-14: «indexar RR Motion y RR Imagen para que todo lo que se
 * edite ahí sea muy fácil de volver a llevar al Content Hub y de pasar al
 * Drive». Cada botón abre el editor con esta pieza cargada como contexto: allí
 * una barra muestra el nombre de la pieza, detecta lo que se exporta y ofrece
 * subirlo aquí como versión nueva o abrir la carpeta del cliente en Drive.
 */
export function EditarPieza({ slug, ideaId, drive, modo }: { slug: string; ideaId: string; drive: string | null; modo: 'grabado' | 'ia' }) {
  const q = `?pieza=${encodeURIComponent(ideaId)}`;
  return (
    <section className="rr-editar-pieza anim-rise" aria-labelledby="editar-pieza-titulo">
      <div className="rr-editar-cabeza">
        <h2 id="editar-pieza-titulo">Editar y entregar</h2>
        <p>Lo que exportes en el editor vuelve a esta pieza como versión nueva, o va directo a la carpeta del cliente.</p>
      </div>
      <div className="rr-editar-opciones">
        <Link href={`/${slug}/editar/foto${q}`} className="rr-editar-opcion">
          <span className="rr-editar-icono" aria-hidden="true">🖼</span>
          <span><b>RR Imagen</b><small>Foto, carrusel o portada{modo === 'ia' ? ' · variaciones de fondo, personaje o texto' : ''}</small></span>
          <span className="rr-editar-flecha" aria-hidden="true">↗</span>
        </Link>
        <Link href={`/${slug}/editar/video${q}`} className="rr-editar-opcion">
          <span className="rr-editar-icono" aria-hidden="true">🎬</span>
          <span><b>RR Motion</b><small>Reel, video o animación</small></span>
          <span className="rr-editar-flecha" aria-hidden="true">↗</span>
        </Link>
        {drive && (
          <a href={`https://drive.google.com/drive/folders/${encodeURIComponent(drive)}`} target="_blank" rel="noopener noreferrer" className="rr-editar-opcion">
            <span className="rr-editar-icono" aria-hidden="true">📁</span>
            <span><b>Drive del cliente</b><small>Para videos y archivos grandes</small></span>
            <span className="rr-editar-flecha" aria-hidden="true">↗</span>
          </a>
        )}
      </div>
    </section>
  );
}
