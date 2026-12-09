'use client';

import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { EditorEmbebido } from '@/components/editor-embebido';
import { modoDeArchivo, type ModoEditor } from '@/lib/editor-embebido';
import { uploadAsset, type AssetStage } from '@/lib/workspace-client';

/** Lo mínimo de una pieza que esta pantalla necesita para nombrarla. */
export type PiezaParaEditar = { id: string; code: string; title: string };

type Props = {
  modo: ModoEditor;
  projectSlug: string;
  projectName: string;
  /** La etapa con la que se registra la versión. La decide el servidor, no esta pantalla. */
  etapa: AssetStage;
  /** Versión siguiente de esa etapa en la pieza, contada en el servidor. */
  numeroVersion: number;
  pieza: PiezaParaEditar | null;
  piezas: PiezaParaEditar[];
};

const ROTULO: Record<ModoEditor, { nombre: string; archivo: string; ayuda: string }> = {
  foto: {
    nombre: 'RR IMAGEN',
    archivo: 'ELIGE UNA FOTO · SE EDITA AQUÍ',
    ayuda: 'JPG, PNG, WEBP, GIF, AVIF o HEIC. Se recorta, gira y ajusta en esta pantalla.',
  },
  video: {
    nombre: 'RR MOTION',
    archivo: 'ELIGE UN VIDEO · SE EDITA AQUÍ',
    ayuda: 'MP4, WEBM, MOV, M4V u OGV. Se elige el tramo y se guarda la portada del fotograma.',
  },
};

/**
 * RR IMAGEN y RR MOTION: editar una foto o un video fuera de la ficha.
 *
 * Por qué se elige una pieza antes de elegir el archivo: `/api/subir` escribe
 * cada versión en `rr_hub_assets` con su `idea_id`, y sin pieza el archivo se
 * subiría al bucket y no aparecería en ninguna ficha — un objeto que existe y
 * que nadie ve. La pieza no es un trámite: es dónde queda la versión.
 *
 * El editor es el MISMO de la ficha (`EditorEmbebido`) y guarda por el mismo
 * camino (`uploadAsset` → `/api/subir`), con el mismo contrato de proyecto,
 * etapa y etiqueta de versión. Lo único nuevo es dónde se abre.
 */
export function RREditorPage({ modo, projectSlug, projectName, etapa, numeroVersion, pieza, piezas }: Props) {
  const rotulo = ROTULO[modo];
  const [abierto, setAbierto] = useState<{ url: string; nombre: string; archivoOriginal: File | null } | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState('');
  const [error, setError] = useState('');
  // La versión que se está por guardar. Arranca en la que contó el servidor y
  // sube con cada guardado bueno: si no, dos ediciones seguidas sin recargar
  // quedarían las dos como `v3` y el historial diría dos veces lo mismo.
  const [version, setVersion] = useState(numeroVersion);
  const urlRef = useRef<string | null>(null);

  const cerrar = useCallback(() => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setAbierto(null);
  }, []);

  // Una URL de objeto que nadie revoca deja el archivo en memoria hasta cerrar
  // la pestaña; con videos de rodaje eso es un video entero.
  useEffect(() => () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
  }, []);

  function elegirArchivo(event: React.ChangeEvent<HTMLInputElement>) {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo) return;
    // El tipo se comprueba contra el modo, no contra lo que el input deja
    // elegir: el `accept` es una sugerencia del navegador y se puede saltar.
    if (modoDeArchivo(archivo.type, archivo.name) !== modo) {
      setAviso('');
      setError(
        modo === 'foto'
          ? `RR IMAGEN edita fotos. «${archivo.name}» no es una foto.`
          : `RR MOTION edita videos. «${archivo.name}» no es un video.`,
      );
      return;
    }
    setError('');
    setAviso('');
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    const url = URL.createObjectURL(archivo);
    urlRef.current = url;
    setAbierto({
      url,
      nombre: archivo.name,
      // Solo la foto puede guardarse tal cual: el video no entra en el bucket,
      // y lo que se guarda de un video es su portada exportada.
      archivoOriginal: modo === 'foto' ? archivo : null,
    });
  }

  async function guardar(archivo: File, etiqueta: string) {
    if (!pieza) return;
    setOcupado(true);
    const { error: fallo } = await uploadAsset({
      ideaId: pieza.id,
      projectSlug,
      stage: etapa,
      file: archivo,
      versionLabel: etiqueta,
    });
    setOcupado(false);
    if (fallo) {
      setError(`No se guardó la versión: ${fallo}`);
      return;
    }
    setError('');
    setAviso(`✓ ${archivo.name} quedó como ${etiqueta} en ${pieza.code}.`);
    setVersion((actual) => actual + 1);
    cerrar();
  }

  return (
    <main className="min-h-screen bg-negro">
      <header className="border-b border-blanco-20 px-5 py-4 md:px-10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3">
          <Link href={`/${projectSlug}`} className="inline-flex min-h-[44px] items-center font-mono text-xs text-blanco-60 hover:text-blanco">
            ← DASHBOARD
          </Link>
          <h1 className="font-display text-2xl font-bold text-blanco">{rotulo.nombre}</h1>
          {pieza ? (
            <Link href={`/${projectSlug}/ideas/${pieza.id}`} className="inline-flex min-h-[44px] items-center font-mono text-xs text-blanco-60 hover:text-blanco">
              VER LA FICHA →
            </Link>
          ) : (
            <span className="font-mono text-[10px] text-blanco-40">{piezas.length} PIEZAS</span>
          )}
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-5 py-8 md:px-10">
        <p className="eyebrow">{projectName} · {modo === 'foto' ? 'RR_IMAGE' : 'RR_MOTION'}</p>
        <h2 className="display-title mt-2">{pieza ? pieza.title : '¿De qué pieza es el archivo?'}</h2>

        {pieza ? (
          <>
            <p className="mt-3 flex flex-wrap items-center gap-3 font-mono text-[11px] text-blanco-50">
              <span>{pieza.code}</span>
              <span aria-hidden>·</span>
              <span>SE GUARDA COMO {etapa.toUpperCase().replace('_', ' ')} · v{version}</span>
              <Link href={`/${projectSlug}/editar/${modo}`} className="underline hover:text-blanco">
                CAMBIAR PIEZA
              </Link>
            </p>

            <label className="mt-5 flex min-h-32 cursor-pointer flex-col items-center justify-center border border-dashed border-blanco-20 p-4 text-center transition-colors hover:border-blanco-40 hover:bg-blanco-05">
              <input
                type="file"
                className="sr-only"
                onChange={elegirArchivo}
                disabled={ocupado}
                accept={modo === 'video' ? 'video/*' : 'image/*'}
                aria-label={modo === 'video' ? 'Elegir un video para editar' : 'Elegir una foto para editar'}
              />
              <span className="font-display text-lg font-bold text-blanco-70">{rotulo.archivo}</span>
              <span className="mt-1 font-mono text-[10px] text-blanco-40">{rotulo.ayuda}</span>
            </label>

            {error && (
              <p role="alert" className="mt-3 border border-mostaza bg-mostaza-05 p-2 font-mono text-[10px] leading-4 text-mostaza">
                {error}
              </p>
            )}
            {aviso && (
              <p role="status" className="mt-3 border border-blanco-20 bg-blanco-05 p-2 font-mono text-[10px] leading-4 text-blanco">
                {aviso}
              </p>
            )}

            {abierto && (
              <EditorEmbebido
                key={abierto.url}
                modo={modo}
                origen={abierto.url}
                nombre={abierto.nombre}
                numeroVersion={version}
                archivoOriginal={abierto.archivoOriginal}
                ocupado={ocupado}
                onCerrar={cerrar}
                onGuardar={(archivo, etiqueta) => { void guardar(archivo, etiqueta); }}
              />
            )}
          </>
        ) : (
          <>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-blanco-60">
              Cada versión editada se guarda dentro de una pieza, con su número de
              versión y su historial. Elige la pieza y después el archivo: se edita
              aquí mismo, sin abrir otra pestaña.
            </p>

            {piezas.length === 0 ? (
              <p className="mt-6 border border-blanco-20 bg-blanco-05 p-3 font-mono text-[10px] leading-5 text-blanco-50">
                {projectName.toUpperCase()} NO TIENE PIEZAS TODAVÍA. CREA UNA PARA
                PODER GUARDAR UNA VERSIÓN EDITADA.
              </p>
            ) : (
              <ul className="mt-6 divide-y divide-blanco-10 border border-blanco-20">
                {piezas.map((candidata) => (
                  <li key={candidata.id}>
                    <Link
                      href={`/${projectSlug}/editar/${modo}?pieza=${candidata.id}`}
                      className="flex min-h-[44px] flex-wrap items-center justify-between gap-2 px-3 py-3 transition-colors hover:bg-blanco-05"
                    >
                      <span className="font-mono text-[11px] text-blanco-50">{candidata.code}</span>
                      <span className="min-w-0 flex-1 px-2 text-sm text-blanco">{candidata.title}</span>
                      <span className="font-mono text-[10px] text-blanco-40">EDITAR →</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </main>
  );
}
