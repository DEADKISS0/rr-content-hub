import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin-guard';
import { getAuditProjects } from '@/lib/data';
import { EstrategiaAdmin } from '@/components/estrategia-admin';

export const dynamic = 'force-dynamic';

/**
 * El alta de pilares de estrategia, en el panel de administración.
 *
 * Es la otra mitad de `/audit/admin`: ahí se ve quién es quién, y aquí se
 * escribe la única cosa del mapa estratégico que no sale de los datos del
 * banco. Sin esta pantalla, `rr_hub_strategy_pillars` solo se llenaría por SQL.
 *
 * Misma guarda y mismo corte que `/audit/admin`: `requireAdmin` corre antes de
 * leer un solo cliente, y quien no es admin recibe un 404 —no un 403— porque el
 * panel no está para confirmar que existe.
 *
 * Sin enlace en el menú de auditoría a propósito: `audit/layout.tsx` no se toca
 * en esta tarea. La ruta se abre por su URL, y el enlace del menú es un cambio
 * aparte y visible.
 */
export default async function EstrategiaAdminPage() {
  const admin = await requireAdmin();
  if (!admin.allowed) notFound();

  const proyectos = await getAuditProjects();

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 md:px-10">
      <header className="mb-8 border-b border-blanco-10 pb-6">
        <p className="eyebrow">[ADMINISTRACIÓN · PILARES DE ESTRATEGIA · SOLO ALTA]</p>
        <h1 className="display-title">La estrategia, escrita.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 text-blanco-60">
          Un pilar es un eje de contenido de un cliente: a quién le habla, en qué tramo del
          embudo entra, cada cuánto sale y cuántas piezas se quieren por ciclo. Nada de esto
          se genera solo: lo que no escribas aquí no aparece en el mapa del cliente.
        </p>
      </header>

      <EstrategiaAdmin
        proyectos={(proyectos as { slug: string; name: string }[]).map((proyecto) => ({
          slug: proyecto.slug,
          name: proyecto.name,
        }))}
      />

      <p className="mt-8 border-t border-blanco-10 pt-5 font-mono text-[10px] leading-5 text-blanco-40">
        TODAVÍA NO HAY EDICIÓN NI BORRADO: lo que se guarda, se queda. La tabla no trae
        ningún pilar de ejemplo, y un cliente sin filas dice «sin pilares cargados» en su
        mapa.
      </p>
    </div>
  );
}
