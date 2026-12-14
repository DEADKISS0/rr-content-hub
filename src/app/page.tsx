import { RRBrand } from "@/components/rr-brand";
import { SelectorTema } from "@/components/selector-tema";
import Link from 'next/link';
import { DEMO_MODE } from '@/lib/demo-mode';
import { catalogoActualDePreview, estaAbiertoEnPreview } from '@/lib/preview-catalog';
import { quienEs } from '@/lib/quien-es';
import { getIdeas, getClientesDeLaPersona } from '@/lib/data';
import { BOARD_COLUMNS } from '@/lib/queues';
import { Icon } from '@/components/ui/icons';
import { logoDeCliente } from '@/lib/logo-cliente';
import { estaActivo, ESPACIO_INTERNO } from '@/lib/clientes-activos';
import { EntradaFlujo, type ClienteFlujo, type Etapa, type Modo } from '@/components/entrada-flujo';

/**
 * MEDIDO 2026-10-03. La puerta de entrada del hub.
 *
 * Antes esta página hacía `firstProject(projects)`: cogía el PRIMER proyecto de
 * la lista y lo pintaba como "PROYECTO ACTIVO", sin menciona que había otros.
 * MEDIDO: una persona con Wundeer y Candilejas abiertos entrando con la sesión de
 * Candilejas veía solo Candilejas, y el selector del menú lateral showed Wundeer
 * repetido. La página respondía "ya estás dentro" sin decir de qué se trata ni
 * dejar elegir. Eso es justo lo que hace inservible una portada: se entra a ciegas.
 *
 * Ahora hace las dos cosas que una portada tiene que hacer:
 *
 * 1. Explicar qué es esto, en una frase y con el flujo a la vista.
 * 2. Dejar elegir proyecto, con el conteo REAL de cada uno al lado. Si solo
 *    tienes un cliente, ese queda destacado; si tienes varios, todos se ven.
 *
 * No se redirige a un cliente "por defecto": elegir es una decisión de quien
 * entra, y meterla automática es lo que escondía el otro.
 */
/*
 * 2026-12-14 (Santiago): «reestructuración completa… que pusieras muchas cosas
 * al comienzo para ir filtrando el flujo». La portada ya no explica el proceso en
 * cuatro bloques ni lista seis tarjetas largas: arriba una frase, y debajo la
 * entrada en tres pasos (cliente → se graba o con IA → etapa) con el conteo real
 * de cada opción. Solo salen los clientes activos; los que están en pausa quedan
 * plegados al final, a un clic.
 */
const ETAPAS_FLUJO: Etapa[] = ['ideas', 'scripts', 'production', 'published'];

/**
 * Los nombres de cliente llegan como los escribió cada quien («Pesquera oro del
 * mar», «Más marcas», «RR aliados»). En la portada van como nombre propio:
 * cada palabra con mayúscula, las siglas intactas y los «de/del» en minúscula.
 */
function nombrePropio(nombre: string): string {
  const menores = new Set(['de', 'del', 'la', 'las', 'el', 'los', 'y', 'e']);
  const todoMayus = nombre === nombre.toUpperCase();
  return nombre.trim().split(/\s+/).map((p, i) => {
    if (/\d/.test(p) || (p.length <= (todoMayus ? 2 : 3) && /^[A-ZÁÉÍÓÚÑ]+$/.test(p) && !menores.has(p.toLowerCase()))) return p;
    const l = p.toLowerCase();
    if (p !== l && p !== p.toUpperCase() && p.charAt(0) === p.charAt(0).toUpperCase()) return p;
    return i > 0 && menores.has(l) ? l : l.charAt(0).toUpperCase() + l.slice(1);
  }).join(' ');
}

export default async function Home() {
  const catalogoPreview = catalogoActualDePreview();
  const enArchivo = catalogoPreview?.projects.filter((p) => !estaAbiertoEnPreview(p)) ?? [];
  const sesion = await quienEs();

  // MEDIDO 2026-10-03. Sin sesión esta página NO inventa nada ni culpa a la base.
  //
  // El fallo del 2026-09-29: la raíz pedía los proyectos ANTES de mirar si había
  // cookie, así que sin sesión salía "Sin proyectos disponibles" y culpaba a
  // Supabase. Era mentira en dos partes.
  //
  // Y una tentación nueva: contar con `getClientesDeLaPersona` sin sesión da
  // `abiertos: []`, que haría pintar "todavía no tienes un cliente abierto" a
  // quien solo no se ha loggedeado todavía. Tampoco es verdad, y esconde la
  // puerta. Sin sesión se va al login, que es donde se teclea el código.
  // SIN PUERTA (2026-10-02). Este `redirect('/login')` venía de la portada de
  // `main`, escrita cuando había un código de cuatro cifras. Con la puerta caída
  // era un 404 para todo el mundo: `/` no llevaba a nada.
  //
  // Ahora, sin sesión, se listan los clientes abiertos (o sea, todos, que es el
  // punto) y se deja elegir. La portada de `main` es mejor que la que había
  // antes: explica de qué va y deja elegir con el conteo real al lado. Se queda
  // esa y se le quita solo esto.


  const { abiertos, cerrados } = await getClientesDeLaPersona();
  // `sesion.proyecto` es el cliente de la cookie (el código con el que entraste).
  // La portada NO decide a cuál se entra: el que ya tienes abierto sale
  // destacado y arriba del todo, con su botón. Cambiar de cliente es otra acción.
  // MEDIDO 2026-10-03: `quienEs()` devuelve `{email, nombre, proyecto}`. No hay
  // un campo `sesion.actual`: ese nombre venía de la idea, no de la base, y no
  // compilaba. Aquí `sesionActual` es el slug del cliente con el que se entró.
  const sesionActual = sesion?.proyecto || null;

  // Con sesión pero sin ningún cliente: se dice aquí, en la propia página, con lo
  // que sí se sabe. Un rebote a una pantalla que no existe es un 404.
  if (abiertos.length === 0) {
    return <main className="grid min-h-screen place-items-center bg-negro px-5 py-20">
      <div className="w-full max-w-2xl border border-blanco-20 p-8 anim-rise">
        <p className="eyebrow">[RR CONTENT HUB]</p>
        <h1 className="mt-4 font-display text-4xl font-bold text-blanco">
          {cerrados.length > 0 ? 'Todavía no tienes un cliente abierto.' : 'Todavía no hay clientes.'}
        </h1>
        <p className="mt-5 text-sm leading-7 text-blanco-60">
          {cerrados.length > 0
            ? 'Tu correo está en la lista, pero ninguno de esos clientes tiene código de entrada. Pídeselo a quien administra el hub.'
            : 'El hub está abierto y la base responde, pero no hay ningún cliente dado de alta. Cuando se cree el primero, aparece aquí.'}
        </p>
      </div>
    </main>;
  }

  // El conteo se pide por cliente y en paralelo, solo para los activos.
  const activos = abiertos.filter((c) => estaActivo(c.slug));
  const enPausa = abiertos.filter((c) => !estaActivo(c.slug));
  const conConteo = await Promise.all(
    activos.map(async (cliente) => ({ cliente, ideas: await getIdeas(cliente.id) })),
  );
  // El que ya tienes abierto va primero y el espacio propio de RR al final. Se
  // ordena para que no haya que buscarlo; la decisión sigue siendo de quien entra.
  conConteo.sort((a, b) =>
    Number(b.cliente.slug === sesionActual) - Number(a.cliente.slug === sesionActual)
    || Number(a.cliente.slug === ESPACIO_INTERNO) - Number(b.cliente.slug === ESPACIO_INTERNO));

  const internos = new Set([ESPACIO_INTERNO, ...(catalogoPreview?.projects.filter((p) => p.operativo === 'interno').map((p) => p.slug) ?? [])]);
  const clientesFlujo: ClienteFlujo[] = conConteo.map(({ cliente, ideas }) => {
    const modoDe = (i: unknown) => ((i as { production_mode?: string | null }).production_mode === 'ia' ? 'ia' : 'grabado');
    const conteo = {} as ClienteFlujo['conteo'];
    for (const modo of ['all', 'grabado', 'ia'] as Modo[]) {
      const delModo = ideas.filter((i) => modo === 'all' || modoDe(i) === modo);
      const fila = { todas: delModo.length } as ClienteFlujo['conteo'][Modo];
      for (const etapa of ETAPAS_FLUJO) {
        const col = BOARD_COLUMNS.find((c) => c.key === etapa)!;
        fila[etapa] = delModo.filter((i) => (col.statuses as readonly string[]).includes(i.status)).length;
      }
      conteo[modo] = fila;
    }
    return {
      slug: cliente.slug,
      name: nombrePropio(cliente.name),
      logo: logoDeCliente(cliente.slug),
      color: cliente.brand_primary_color,
      interno: internos.has(cliente.slug),
      esActual: cliente.slug === sesionActual,
      porVotar: ideas.filter((i) => i.status === 'voting').length,
      conteo,
    };
  });
  const totalPiezas = conConteo.reduce((a, x) => a + x.ideas.length, 0);
  const porVotar = clientesFlujo.reduce((a, c) => a + c.porVotar, 0);
  const clientesExternos = clientesFlujo.filter((c) => !c.interno).length;

  return <main className="rr-home min-h-screen">
    {/* Fondo vivo hecho en CSS: tres halos de la marca que se mueven despacio. */}
    <div className="rr-home-fondo" aria-hidden="true"><span /><span /><span /></div>
    {/* `pb` grande: los flotantes (instalar, guía) viven abajo a la derecha. */}
    <div className="rr-home-wrap">
      <div className="rr-brandbar" aria-label="RR Aliados">
        <RRBrand />
        <div className="rr-brandname"><strong>Content Hub</strong></div>
        <SelectorTema compacto />
      </div>

      <header className="rr-home-hero" aria-labelledby="rr-inicio-title">
        <p className="rr-home-eyebrow"><span className="rr-punto-vivo" aria-hidden="true" /> Mesa de producción RR</p>
        <h1 id="rr-inicio-title">¿Qué vamos a <em>producir</em> hoy?</h1>
        <p className="rr-home-bajada">De idea a publicación en tres pasos: eliges el cliente, cómo se produce y la etapa, y llegas directo a las piezas.</p>
        <ul className="rr-home-cifras" aria-label="Resumen">
          <li><b>{clientesExternos}</b> clientes activos</li>
          <li><b>{totalPiezas}</b> piezas en marcha</li>
          {porVotar > 0 && <li className="rr-home-cifra-mostaza"><b>{porVotar}</b> por votar</li>}
        </ul>
      </header>

      {DEMO_MODE && <p role="status" className="rr-preview-note">{catalogoPreview ? 'Vista de prueba · catálogo cotejado con Atlas y Drive. Los archivos de Estudio son de prueba.' : 'Vista de prueba del Hub real · datos de ejemplo, sin conexión a tu Drive.'}</p>}

      <EntradaFlujo clientes={clientesFlujo} />

      {(enPausa.length > 0 || enArchivo.length > 0 || cerrados.length > 0) && (
        <details className="rr-home-pausa">
          <summary>
            <Icon name="chevron" size={14} />
            En pausa y sin acceso · {enPausa.length + enArchivo.length + cerrados.length}
          </summary>
          <ul>
            {enPausa.map((cliente) => (
              <li key={cliente.slug}>
                <Link href={`/${cliente.slug}`}>{cliente.name}</Link>
                <span>En pausa · sus piezas siguen guardadas</span>
              </li>
            ))}
            {enArchivo.map((p) => (
              <li key={p.slug}><strong>{p.name}</strong><span>{p.operativo === 'pausado' ? 'En pausa' : 'Histórico'} · {p.bankCount} piezas</span></li>
            ))}
            {cerrados.map((c) => (
              <li key={c.slug}><strong>{c.name}</strong><span>{c.motivo === 'sin-codigo' ? 'Sin código de entrada' : 'Tu correo no tiene acceso'}</span></li>
            ))}
          </ul>
        </details>
      )}

      {conConteo.length > 0 && (
        <nav className="rr-home-atajos" aria-label="Atajos">
          <Link href={`/${conConteo[0].cliente.slug}/herramientas`}>🛠 Herramientas: RR Imagen, RR Motion e IA</Link>
          <Link href={`/${conConteo[0].cliente.slug}/metricas`}>📈 Métricas</Link>
        </nav>
      )}
    </div>
  </main>;
}
