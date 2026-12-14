'use client';

import { useEffect, useRef, useState } from 'react';
import { getIdeaScriptVersions, saveIdeaScript } from '@/lib/workspace-client';
import { PUEDE_ESCRIBIR_GUION, type RoleKey } from '@/lib/flow';
import { scriptBlockType, scriptDriveReference, scriptReadBlocks, scriptTrackLines } from '@/lib/script-read-blocks';

const MAX_SCRIPT = 60_000; // El mismo límite que /api/workspace/script.
type Revision = { id: string; content: string; version_label: string; created_at: string };
const CUE = /^(\s*(?:visual|imagen|plano|pregunta|c[aá]mara|acci[oó]n|locuci[oó]n|voz(?:[ \t]+en[ \t]+off)?|di[aá]logo|texto(?:[ \t]+en[ \t]+pantalla)?|sobreimpreso|audio|m[uú]sica|sfx|b-roll|edici[oó]n|cta)\s*:)(.*)$/iu;

function ScriptText({ text, scene = false }: { text: string; scene?: boolean }) {
  return (
    <div className="whitespace-pre-wrap [overflow-wrap:anywhere] text-base leading-7 text-blanco-80">
      {scriptTrackLines(text, scene).map((line, index) => {
        const cue = line.match(CUE);
        return <span className="block min-h-[1lh]" key={index}>{cue ? <><strong className="text-blanco">{cue[1]}</strong>{cue[2]}</> : line}</span>;
      })}
    </div>
  );
}

export function ScriptEditor({ ideaId, initialScript, role }: {
  ideaId: string;
  initialScript: string;
  role: RoleKey | null;
}) {
  const [saved, setSaved] = useState(initialScript);
  const [draft, setDraft] = useState(initialScript);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error: boolean } | null>(null);
  const [versions, setVersions] = useState<Revision[] | null>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const editable = role !== null && PUEDE_ESCRIBIR_GUION.includes(role);
  const drive = scriptDriveReference(saved);
  const blocks = scriptReadBlocks(drive.text);

  useEffect(() => {
    if (editing) textarea.current?.focus();
    else if (restoreFocus.current) {
      editButton.current?.focus();
      restoreFocus.current = false;
    }
  }, [editing]);

  async function loadHistory() {
    if (!role || !editable) return;
    try {
      const response = await getIdeaScriptVersions({ ideaId, role });
      if (response.versions) setVersions(response.versions);
      else setNotice({ text: 'No se pudo cargar el historial. Inténtalo de nuevo.', error: true });
    } catch {
      setNotice({ text: 'No se pudo cargar el historial. Inténtalo de nuevo.', error: true });
    }
  }

  async function save() {
    const text = draft.trim();
    if (!role || !editable || saving || !text || draft.length > MAX_SCRIPT || text === saved.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      const { error } = await saveIdeaScript({ ideaId, script: text, role });
      if (error) {
        setNotice({ text: 'No se pudo guardar: ' + error, error: true });
        return;
      }
      setSaved(text);
      restoreFocus.current = true;
      setEditing(false);
      setNotice({ text: 'Guion guardado.', error: false });
      if (versions !== null) void loadHistory();
    } catch {
      setNotice({ text: 'No se pudo guardar. El borrador sigue aquí; intenta de nuevo.', error: true });
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="guion" aria-labelledby="guion-titulo" className="mb-8 min-w-0 scroll-mt-24 border border-blanco-20 bg-blanco-05 p-4 sm:p-7">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="eyebrow">Producción · Guion</p>
          <h2 id="guion-titulo" className="mt-2 font-display text-2xl font-bold text-blanco sm:text-3xl">Guion completo</h2>
          {!editing && blocks.some(block => block.heading) && (
            <p className="mt-2 text-sm text-blanco-70">
              Escenas y plan de producción · texto completo
            </p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {drive.url && (
            <a href={drive.url} target="_blank" rel="noopener noreferrer"
              className="btn-ghost min-h-11 px-3 text-xs focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mostaza">
              Ver este guion en Drive <span className="sr-only">(abre en una pestaña nueva)</span>
            </a>
          )}
        {editable && !editing && (
          <button ref={editButton} type="button" className="btn-ghost min-h-11 px-3 text-xs"
            onClick={() => { setDraft(saved); setNotice(null); setEditing(true); }}>
            {saved.trim() ? 'Editar guion' : 'Escribir guion'}
          </button>
        )}
        </div>
      </div>

      {editable && editing ? (
        <form className="mt-5 space-y-3" aria-busy={saving} onSubmit={event => { event.preventDefault(); void save(); }}>
          <label htmlFor="guion-texto" className="sr-only">Texto completo del guion</label>
          <textarea id="guion-texto" ref={textarea} value={draft} onChange={event => setDraft(event.target.value)}
            aria-describedby="guion-limite" readOnly={saving}
            className="min-h-72 w-full resize-y border border-blanco-30 bg-negro p-3 text-base leading-7 text-blanco focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mostaza"
            placeholder="Escena 1 — Apertura&#10;Visual:&#10;Locución:&#10;Texto en pantalla:" />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p id="guion-limite" className="text-sm text-blanco-70">
              {draft.length.toLocaleString('es-CO')} / 60 000 caracteres{draft.length > MAX_SCRIPT && ' · Reduce el texto para guardar.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={saving} className="btn-ghost min-h-11"
                onClick={() => { setDraft(saved); setNotice(null); restoreFocus.current = true; setEditing(false); }}>Cancelar</button>
              <button type="submit" disabled={saving || !draft.trim() || draft.length > MAX_SCRIPT || draft.trim() === saved.trim()}
                className="btn-brutal min-h-11 text-sm">
                {saving ? 'Guardando…' : 'Guardar guion'}
              </button>
            </div>
          </div>
        </form>
      ) : blocks.length ? (
        <div className="mt-4 max-w-4xl space-y-3">
          {blocks.map((block, index) => {
            const kind = scriptBlockType(block.heading);
            return (
              <div key={index} className={kind === 'plan'
                ? 'min-w-0 border border-blanco-20 border-l-4 border-l-mostaza bg-mostaza-05 p-3 sm:p-5'
                : 'min-w-0 border border-blanco-20 bg-negro/40 p-3 sm:p-5'}>
                {block.heading && <h3 className="mb-2 text-base font-bold text-mostaza [overflow-wrap:anywhere]">{block.heading}</h3>}
                {block.text && <ScriptText text={block.text} scene={kind === 'scene'} />}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="mt-4 border border-dashed border-blanco-20 p-4 text-sm leading-6 text-blanco-70">
          Todavía no hay guion en esta pieza.
        </p>
      )}

      <div aria-live="polite">{notice && <p role={notice.error ? 'alert' : undefined}
        className="mt-3 border border-blanco-20 px-3 py-2 text-sm text-blanco">{notice.text}</p>}</div>

      {editable && !editing && (
        <details className="mt-4 border-t border-blanco-20 pt-3" onToggle={event => {
          if (event.currentTarget.open && versions === null) void loadHistory();
        }}>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-blanco-70">
            Historial del guion{versions?.length ? ' · ' + versions.length + ' revisiones' : ''}
          </summary>
          {versions?.length === 0 && <p className="text-sm text-blanco-70">Todavía no hay revisiones.</p>}
          <div className="space-y-3">
            {versions?.map(version => (
              <details key={version.id} className="border border-blanco-20 p-3">
                <summary className="cursor-pointer text-sm text-blanco-80">{version.version_label} · {version.created_at.slice(0, 10)}</summary>
                <div className="mt-2"><ScriptText text={version.content} /></div>
              </details>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
