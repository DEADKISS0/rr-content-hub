import Link from 'next/link';
import { SelectorTema } from '@/components/selector-tema';

export default function AyudaPage() {
  return <main className="rr-desk"><div className="rr-desk-inner">
    <div className="rr-review-top-tools"><Link href="/" className="rr-back-link">Inicio de Content Hub</Link><SelectorTema /></div>
    <header className="rr-desk-hero"><p className="rr-desk-eyebrow">RR Aliados · Ayuda</p><h1>Cómo usar el Hub</h1><p>Dos recorridos distintos, según lo que viniste a hacer.</p></header>
    <div className="rr-ops-grid">
      <section className="rr-ops-card"><h2>Si eres cliente</h2><p>Abre la propuesta que te enviaron. Lee su versión, aprueba o deja el cambio que necesitas. No tienes que recorrer el tablero de producción.</p></section>
      <section className="rr-ops-card"><h2>Si haces parte del equipo</h2><p>En Piezas encuentras el trabajo. En Estudio gestionas archivos y edición. En Operación están el rodaje, publicación, métricas y las herramientas de planificación.</p></section>
      <section className="rr-ops-card"><h2>Instalar la app</h2><p>En un iPhone, abre Safari y elige Compartir, luego Añadir a pantalla de inicio. En otros navegadores, usa Instalar si el navegador lo ofrece.</p></section>
    </div>
  </div></main>;
}
