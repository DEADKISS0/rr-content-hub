'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function AyudaContextual({ slug }: { slug: string }) {
  const ruta = usePathname() || '';
  const isStudio = ruta.endsWith('/material');
  const isOps = ruta.endsWith('/operacion');
  return <details className="rr-help-inline">
    <summary>Cómo se usa</summary>
    <div className="rr-help-copy">
      {isStudio ? <><strong>De un archivo a una entrega</strong><ol>
        <li>Elige la carpeta del proyecto.</li><li>Abre el original en RR Imagen o RR Motion.</li><li>Guarda la versión final sin reemplazar el original.</li>
      </ol></> : isOps ? <><strong>Herramientas del equipo</strong><ol>
        <li>Prepara el plan y la votación.</li><li>Sigue el rodaje y la edición.</li><li>Verifica la publicación y sus métricas.</li>
      </ol></> : <><strong>El camino de una pieza</strong><ol>
        <li>Organiza el brief en Piezas.</li><li>Presenta la versión para revisión.</li><li>Produce y entrega desde Estudio.</li>
      </ol></>}
      <Link href={isStudio ? `/${slug}/ideas` : `/${slug}/material`}>{isStudio ? 'Ir a Piezas' : 'Ir a Estudio'}</Link>
      <Link href="/ayuda">Guía completa e instalación</Link>
    </div>
  </details>;
}
