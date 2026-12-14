import { NextResponse } from 'next/server';
import { getIndiceBusqueda } from '@/lib/data';
import { buscar } from '@/lib/buscar';

export const dynamic = 'force-dynamic';

/**
 * Búsqueda global: piezas, comentarios y atajos de todos los clientes visibles.
 * Solo lectura y sobre el mismo catálogo que ya muestra el hub; no expone nada
 * que el tablero no enseñe.
 */
export async function GET(request: Request) {
  const q = (new URL(request.url).searchParams.get('q') ?? '').slice(0, 120);
  if (!q.trim()) return NextResponse.json({ resultados: [] });
  const indice = await getIndiceBusqueda();
  const resultados = buscar(indice, q, 20).map(({ cuerpo: _cuerpo, ...resto }) => resto);
  return NextResponse.json({ resultados }, { headers: { 'Cache-Control': 'no-store' } });
}
