import { notFound, redirect } from 'next/navigation';
import { quienEs } from '@/lib/quien-es';

/**
 * Las mismas dos pantallas, sin cliente en la URL: `/editar/foto` y `/editar/video`.
 *
 * Existen porque el apartado se pide y se escribe así —«el rr image y rr
 * motion»— y porque un enlace guardado o compartido no puede llevar a un 404.
 * El editor vive en `/<slug>/editar/<modo>`, que es donde hay piezas que
 * editar, así que aquí solo se resuelve el cliente.
 *
 * De dónde sale el cliente: de la cookie firmada del hub, con `quienEs()`, que
 * solo LEE (`leerSesion`). No crea sesión, no escribe la cookie y no decide
 * permisos. Si no hay sesión no se inventa un cliente: se manda a la portada,
 * que es donde se elige con qué cliente se entra.
 */
export default async function EditarSinCliente({ params }: { params: Promise<{ modo: string }> }) {
  const { modo } = await params;
  if (modo !== 'foto' && modo !== 'video') notFound();

  const sesion = await quienEs();
  if (!sesion?.proyecto) redirect('/');

  redirect(`/${sesion.proyecto}/editar/${modo}`);
}
