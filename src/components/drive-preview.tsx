import { parsearEnlaceDrive, urlExternaSegura } from '@/lib/drive-enlace';

/**
 * Última entrega de contenido editado en Google Drive.
 *
 * Si el enlace es un archivo soportado, se pinta la vista previa canónica de
 * Drive en un iframe y SIEMPRE queda al lado el enlace visible para abrirlo.
 * Si no es embebible (una carpeta, un enlace viejo o cualquier otra cosa), no
 * se finge un iframe: se muestra solo el enlace de respaldo.
 *
 * El iframe no pide ni recibe tokens de Drive y no proxea bytes: lo que se ve
 * depende de los permisos de compartir que tenga el archivo en Drive.
 */
export function DrivePreview({ url, title }: { url: string; title: string }) {
  const enlace = parsearEnlaceDrive(url);

  if (enlace) {
    return (
      <section
        aria-label="Entrega en Google Drive"
        className="overflow-hidden border border-blanco-20 bg-blanco-05"
      >
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-blanco-10 px-4 py-3">
          <div>
            <p className="mono-label text-blanco-50">[ENTREGA EN GOOGLE DRIVE]</p>
            <p className="mt-1 font-mono text-[10px] text-blanco-40">
              La vista previa depende de los permisos de compartir del archivo en Drive.
            </p>
          </div>
          <a
            href={enlace.fallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="shrink-0 font-mono text-[10px] text-blanco-60 underline decoration-dotted underline-offset-4 hover:text-blanco"
          >
            ABRIR EN GOOGLE DRIVE ↗
          </a>
        </header>
        <div className="bg-negro p-3 sm:p-4">
          <iframe
            title={`Vista previa de ${title} en Google Drive`}
            src={enlace.embedUrl}
            loading="lazy"
            referrerPolicy="strict-origin-when-cross-origin"
            sandbox="allow-scripts allow-same-origin allow-popups"
            allow="autoplay; encrypted-media"
            className="aspect-video w-full border-0 bg-white"
          />
        </div>
      </section>
    );
  }

  const respaldo = urlExternaSegura(url);
  return (
    <section
      aria-label="Entrega en Google Drive"
      className="border border-dashed border-blanco-20 bg-blanco-05 p-4"
    >
      <p className="mono-label text-blanco-50">[ENTREGA EN GOOGLE DRIVE · SIN VISTA PREVIA]</p>
      <p className="mt-2 text-sm leading-6 text-blanco-60">
        Este enlace no es un archivo de Drive compatible con la vista previa
        (por ejemplo, puede ser una carpeta). Ábrelo directamente en Drive.
      </p>
      {respaldo && (
        <a
          href={respaldo}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-3 inline-block font-mono text-[10px] text-blanco-60 underline decoration-dotted underline-offset-4 hover:text-blanco"
        >
          ABRIR EL ENLACE EN DRIVE ↗
        </a>
      )}
    </section>
  );
}
