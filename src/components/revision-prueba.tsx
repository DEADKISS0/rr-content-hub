'use client';

import Link from 'next/link';
import { useState } from 'react';
import { allowedTransitions, esEsperaDelCliente, type WorkflowStatus } from '@/lib/flow';
import { RRBrand } from './rr-brand';
import { SelectorTema } from './selector-tema';

const PIEZAS: readonly { id: string; etapa: string; nombre: string; brief: string; estado: WorkflowStatus; revision: number; escenas: string[] }[] = [
  { id: 'idea', etapa: 'Concepto', nombre: 'Del origen a la entrega', brief: 'Seguir el recorrido del producto en tres escenas. Queremos que se vea el cuidado detrás de cada paso, sin hacer un anuncio genérico.', estado: 'pending_approval', revision: 1, escenas: ['Una mano abre la caja', 'Primer plano del proceso', 'Producto listo para entregar'] },
  { id: 'guion', etapa: 'Guion', nombre: 'Una historia en 30 segundos', brief: 'Una pieza vertical para presentar el producto. La voz ubica al público y el texto en pantalla destaca la acción, sin repetir lo que se oye.', estado: 'pending_script_review', revision: 2, escenas: ['00:00–00:05 · Mostrar el producto', '00:05–00:24 · Ver una acción concreta', '00:24–00:30 · Invitación final'] },
];
type Decision = { etiqueta: string; nota: string };
const etiquetaDecision = (decision: Decision) => decision.etiqueta.startsWith('APROBAR') ? 'Aprobado' : decision.etiqueta.startsWith('ARCHIVAR') ? 'Archivado' : 'Ajustes solicitados';

export function RevisionPrueba({ nombreProyecto, volver }: { nombreProyecto: string; volver: string }) {
  const [decisiones, registrar] = useState<Record<string, Decision>>({});
  const [notas, anotar] = useState<Record<string, string>>({});
  const [seleccion, seleccionar] = useState('idea');
  const [paso, mostrarPaso] = useState(0);
  const [ultimo, setUltimo] = useState('');
  const pendientes = PIEZAS.filter(p => !decisiones[p.id]).length;
  const pieza = PIEZAS.find(p => p.id === seleccion) ?? PIEZAS[0];
  const resultado = decisiones[pieza.id];
  const acciones = allowedTransitions('client_approver', pieza.estado);

  function decidir(etiqueta: string) {
    const accion = esEsperaDelCliente(pieza.estado) && allowedTransitions('client_approver', pieza.estado).find(a => a.label === etiqueta);
    if (!accion || decisiones[pieza.id]) return;
    registrar(prev => prev[pieza.id] ? prev : { ...prev, [pieza.id]: { etiqueta: accion.label, nota: notas[pieza.id]?.trim() || '' } });
    setUltimo(etiquetaDecision({ etiqueta, nota: '' }) + ' en esta prueba.');
  }

  return <main className="rr-review-room">
    <div className="rr-review-frame">
      <header className="rr-review-top">
        <div><RRBrand size="small" /><span className="rr-review-identity"><strong>{nombreProyecto}</strong><small>Revisión de contenido</small></span></div>
        <div className="rr-review-top-tools"><Link href={volver}>Mesa del equipo</Link><SelectorTema compacto /></div>
      </header>
      <div className="rr-review-intro">
        <div><p className="rr-inbox-kicker">ESPACIO DEL CLIENTE</p><h1>Por revisar</h1><p>Comprueba qué versión vas a aprobar o qué debe ajustar el equipo.</p></div>
        <span className="rr-review-count">{pendientes} {pendientes === 1 ? 'pendiente' : 'pendientes'}</span>
      </div>
      <p className="rr-preview-band"><strong>Vista de prueba.</strong> Las propuestas son ficticias y las decisiones no se envían.</p>

      <div className="rr-review-layout">
        <nav className="rr-review-sidebar" aria-label="Piezas para revisar">
          <h2>Bandeja</h2>
          {PIEZAS.map(p => <button type="button" key={p.id} aria-pressed={p.id === seleccion} onClick={() => { seleccionar(p.id); mostrarPaso(0); setUltimo(''); }}>
            <span className="rr-review-list-kicker">{p.etapa} / V{p.revision}</span><strong>{p.nombre}</strong>
            <span className="rr-review-list-status">{decisiones[p.id] ? etiquetaDecision(decisiones[p.id]) : 'Por decidir'}</span>
          </button>)}
          <details className="rr-review-help"><summary>Cómo se usa</summary><p>Elige una pieza, mira la versión y deja una decisión. Si pides ajustes, puedes indicar qué cambiar.</p></details>
        </nav>

        <article className="rr-review-sheet" aria-labelledby="rr-review-name" key={pieza.id}>
          <div className="rr-review-sheet-head">
            <p>{pieza.etapa} <span>·</span> Versión {pieza.revision}</p>
            <h2 id="rr-review-name">{pieza.nombre}</h2>
            <p>{pieza.brief}</p>
          </div>
          <div className="rr-board-preview" data-pieza={pieza.id} data-frame={paso} aria-label="Vista previa del storyboard">
            <span className="rr-preview-label">STORYBOARD DE EJEMPLO</span>
            <span className="rr-preview-index" aria-hidden="true">0{paso + 1}</span>
            <div className="rr-preview-framecaption"><span>Escena {paso + 1} de {pieza.escenas.length}</span><strong>{pieza.escenas[paso]}</strong></div>
          </div>
          <div className="rr-story-tabs" aria-label="Escenas">
            {pieza.escenas.map((escena, i) => <button type="button" key={escena} aria-pressed={paso === i} aria-label={`Escena ${i + 1}: ${escena}`} onClick={() => mostrarPaso(i)}><span>{String(i + 1).padStart(2, '0')}</span>{escena}</button>)}
          </div>
        </article>

        <section className="rr-review-decision" aria-labelledby="rr-decision-title">
          <p className="rr-inbox-kicker">VERSIÓN {pieza.revision} · {pieza.etapa}</p>
          <h2 id="rr-decision-title">Tu decisión</h2>
          <p role="status">{ultimo}</p>
          {resultado ? <div className="rr-reviewed">
            <strong>{etiquetaDecision(resultado)}</strong>
            {resultado.nota && <p>«{resultado.nota}»</p>}
            <p>{resultado.etiqueta.startsWith('APROBAR') ? 'El equipo puede pasar a la siguiente etapa.' : resultado.etiqueta.startsWith('ARCHIVAR') ? 'La propuesta sale de la bandeja activa.' : 'El equipo prepara una versión corregida para otra revisión.'}</p>
            {pendientes > 0 && <button className="rr-reset-demo" type="button" onClick={() => { seleccionar(PIEZAS.find(x => !decisiones[x.id])?.id || 'idea'); mostrarPaso(0); setUltimo(''); }}>Ver siguiente pendiente</button>}
          </div> : <>
            <label className="rr-review-label" htmlFor={`nota-${pieza.id}`}>Comentario para el equipo</label>
            <textarea id={`nota-${pieza.id}`} rows={4} maxLength={500} placeholder="Ej.: acortar la introducción." value={notas[pieza.id] || ''} onChange={e => anotar({ ...notas, [pieza.id]: e.target.value })} />
            <div className="rr-review-actions">{acciones.filter(a => !a.label.startsWith('ARCHIVAR')).map(a => <button type="button" key={a.to} data-primary={a.label.startsWith('APROBAR')} onClick={() => decidir(a.label)}>{a.label.startsWith('APROBAR') ? 'Aprobar esta versión' : 'Pedir ajustes'}</button>)}</div>
            {acciones.some(a => a.label.startsWith('ARCHIVAR')) && <details className="rr-review-more"><summary>Otra opción</summary><button type="button" onClick={() => decidir('ARCHIVAR PROPUESTA')}>Archivar propuesta</button></details>}
          </>}
          {pendientes < PIEZAS.length && <button type="button" onClick={() => { registrar({}); anotar({}); seleccionar('idea'); mostrarPaso(0); setUltimo('Ejemplo reiniciado.'); }} className="rr-reset-link">Reiniciar prueba</button>}
        </section>
      </div>
    </div>
  </main>;
}
