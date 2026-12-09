'use client';

import { useState } from 'react';

/**
 * El formulario de alta de un pilar de estrategia.
 *
 * Siete campos, ni uno más: cliente, pilar, a quién le habla, etapa del embudo,
 * cadencia, meta de volumen y notas. No hay campos derivados ni valores
 * propuestos: si la persona no lo escribe, la fila queda vacía en ese campo.
 *
 * La validación de verdad vive en el servidor (`validarPilar`), y el mensaje que
 * devuelve se enseña tal cual. Repetir aquí los límites de caracteres sería
 * tener dos reglas que se separan en el primer cambio.
 *
 * La escritura va por `/api/admin/estrategia` porque el navegador no escribe en
 * la base: la ruta tiene el guard de admin y la clave del servidor.
 */
type Proyecto = { slug: string; name: string };

type Estado = { tipo: 'quieto' } | { tipo: 'guardando' } | { tipo: 'error'; mensaje: string } | { tipo: 'listo'; mensaje: string };

export function EstrategiaAdmin({ proyectos }: { proyectos: Proyecto[] }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'quieto' });

  async function enviar(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    // `currentTarget` deja de ser válido después del `await`: se guarda antes.
    const formulario = evento.currentTarget;
    const datos = new FormData(formulario);
    const cuerpo = {
      proyecto: datos.get('proyecto'),
      pilar: datos.get('pilar'),
      audiencia: datos.get('audiencia'),
      funnel_stage: datos.get('funnel_stage'),
      cadence: datos.get('cadence'),
      target_count: datos.get('target_count'),
      notas: datos.get('notas'),
    };

    setEstado({ tipo: 'guardando' });
    try {
      const respuesta = await fetch('/api/admin/estrategia', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(cuerpo),
      });
      const resultado = (await respuesta.json().catch(() => ({}))) as { error?: string; pilar?: { pilar?: string } };
      if (!respuesta.ok) {
        setEstado({ tipo: 'error', mensaje: resultado.error ?? `El servidor respondió ${respuesta.status}.` });
        return;
      }
      formulario.reset();
      setEstado({ tipo: 'listo', mensaje: `Guardado: ${resultado.pilar?.pilar ?? String(cuerpo.pilar)}.` });
    } catch (fallo) {
      setEstado({ tipo: 'error', mensaje: fallo instanceof Error ? fallo.message : 'No se pudo hablar con el servidor.' });
    }
  }

  const campo = 'mt-1 w-full border border-blanco-20 bg-negro px-3 py-2 font-mono text-xs text-blanco focus:border-fucsia focus:outline-none';
  const rotulo = 'font-mono text-[10px] tracking-[0.08em] text-blanco-50';

  return (
    <form onSubmit={enviar} className="grid gap-4 sm:grid-cols-2">
      <label className="sm:col-span-2">
        <span className={rotulo}>CLIENTE</span>
        <select name="proyecto" className={campo} defaultValue={proyectos[0]?.slug ?? ''} required>
          {proyectos.length === 0 && <option value="">SIN CLIENTES</option>}
          {proyectos.map((proyecto) => (
            <option key={proyecto.slug} value={proyecto.slug}>
              {proyecto.name}
            </option>
          ))}
        </select>
      </label>

      <label>
        <span className={rotulo}>PILAR</span>
        <input name="pilar" className={campo} required placeholder="Confianza" />
      </label>

      <label>
        <span className={rotulo}>A QUIÉN LE HABLA</span>
        <input name="audiencia" className={campo} placeholder="Clientas nuevas" />
      </label>

      <label>
        <span className={rotulo}>ETAPA DEL EMBUDO</span>
        <input name="funnel_stage" className={campo} placeholder="Fondo" />
      </label>

      <label>
        <span className={rotulo}>CADENCIA</span>
        <input name="cadence" className={campo} placeholder="Semanal" />
      </label>

      <label>
        <span className={rotulo}>META DE VOLUMEN</span>
        <input name="target_count" className={campo} inputMode="numeric" placeholder="4" />
      </label>

      <label className="sm:col-span-2">
        <span className={rotulo}>NOTAS</span>
        <textarea name="notas" className={`${campo} h-24`} placeholder="Lo que hay que saber de este eje" />
      </label>

      <div className="sm:col-span-2">
        <button
          type="submit"
          disabled={estado.tipo === 'guardando' || proyectos.length === 0}
          className="border border-fucsia px-5 py-2 font-mono text-[11px] tracking-[0.08em] text-blanco transition-colors hover:bg-fucsia disabled:border-blanco-20 disabled:text-blanco-40"
        >
          {estado.tipo === 'guardando' ? 'GUARDANDO…' : 'GUARDAR PILAR'}
        </button>
        {estado.tipo === 'error' && (
          <p data-testid="estrategia-admin-error" className="mt-3 border border-mostaza px-3 py-2 font-mono text-[10px] leading-5 text-mostaza">
            {estado.mensaje}
          </p>
        )}
        {estado.tipo === 'listo' && (
          <p className="mt-3 border border-blanco-20 px-3 py-2 font-mono text-[10px] leading-5 text-blanco-60">
            {estado.mensaje}
          </p>
        )}
      </div>
    </form>
  );
}
