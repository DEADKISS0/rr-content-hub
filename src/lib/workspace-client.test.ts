import { afterEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { buildIdeaPack, updateIdea } from './workspace-client';
import { ScriptEditor } from '@/components/script-editor';
import { EnhancedIdeaCollaboration } from '@/components/collaboration-enhanced';
import { IdeaEditor } from '@/components/idea-editor';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

/**
 * El brief automático es lo que lee el equipo antes de rodar. Antes de esta
 * ronda (2026-09-27) escribía lo mismo para cualquier referencia: un reel de
 * Instagram, un post de Drive y un TikTok recibían literalmente la misma
 * instrucción de cámara. Estas pruebas fijan que la referencia cambia el
 * consejo, y que el texto no inventa datos que no tiene.
 */
const base = { title: 'Macro: textura que se siente', objective: 'Que se sienta la tela', description: 'Plano detalle' };

describe('buildIdeaPack', () => {
  it('el guion siempre lleva título, objetivo y referencia', () => {
    const pack = buildIdeaPack({ ...base, reference: 'https://www.instagram.com/reel/DcN2tugtTc-/' });
    expect(pack.script).toContain('Macro: textura que se siente');
    expect(pack.script).toContain('Que se sienta la tela');
    expect(pack.script).toContain('https://www.instagram.com/reel/DcN2tugtTc-/');
  });

  it('un reelVertical no recibe las mismas indicaciones que un post de Drive', () => {
    const reel = buildIdeaPack({ ...base, reference: 'https://www.instagram.com/reel/DcN2tugtTc-/' });
    const drive = buildIdeaPack({ ...base, reference: 'https://drive.google.com/file/d/abc123/view' });
    expect(reel.camera).not.toBe(drive.camera);
    expect(reel.edit).not.toBe(drive.edit);
  });

  it('un reel dice vertical y un post de Drive no', () => {
    const reel = buildIdeaPack({ ...base, reference: 'https://www.instagram.com/reel/DcN2tugtTc-/' });
    expect(reel.camera).toMatch(/vertical/i);
    const drive = buildIdeaPack({ ...base, reference: 'https://drive.google.com/file/d/abc123/view' });
    expect(drive.camera).not.toMatch(/vertical/i);
  });

  it('el guion explica de qué es la referencia, no solo la repite', () => {
    const pack = buildIdeaPack({ ...base, reference: 'https://www.instagram.com/reel/DcN2tugtTc-/' });
    expect(pack.script).toMatch(/QUÉ ESTAMOS COPIANDO DE LA REFERENCIA/);
    expect(pack.script).toMatch(/Reel vertical/);
  });

  it('una referencia desconocida no inventa: lo dice y pide abrirla', () => {
    const pack = buildIdeaPack({ ...base, reference: 'https://ejemplo.com/cosas' });
    expect(pack.script).toMatch(/ábrela antes de rodar/i);
  });

  it('sin referencia, el guion avisa que falta', () => {
    const pack = buildIdeaPack({ ...base, reference: '' });
    expect(pack.script).toContain('Pendiente de enlace visual');
  });

  it('los tres campos del brief nunca salen vacíos', () => {
    const pack = buildIdeaPack({ title: '', objective: '', description: '', reference: '' });
    for (const campo of [pack.camera, pack.talent, pack.edit, pack.script]) {
      expect(campo.trim().length).toBeGreaterThan(20);
    }
  });
});

describe('controles de UI según el rol canónico', () => {
  const colaboracionBase = {
    projectSlug: 'c2ls',
    ideaId: 'idea-1',
    comentariosIniciales: [],
    assetsIniciales: [],
    timelineInicial: [],
    equipo: [],
  };

  it('ScriptEditor oculta la edición a quien no está en PUEDE_ESCRIBIR_GUION y la conserva para editor', () => {
    const sinGuion = renderToStaticMarkup(
      createElement(ScriptEditor, {
        ideaId: 'idea-1',
        initialScript: 'GUION VISIBLE',
        role: 'client_approver',
      }),
    );
    expect(sinGuion).toContain('GUION VISIBLE');
    expect(sinGuion).not.toContain('EDITAR GUION');
    expect(sinGuion).toMatch(/solo lectura|no edita|sin permiso/i);

    const conGuion = renderToStaticMarkup(
      createElement(ScriptEditor, {
        ideaId: 'idea-1',
        initialScript: 'GUION VISIBLE',
        role: 'editor',
      }),
    );
    expect(conGuion).toContain('GUION VISIBLE');
    expect(conGuion).toContain('EDITAR GUION');
  });

  it('Collaboration oculta subida y Drive a roles fuera de PUEDE_EDITAR y conserva comentarios', () => {
    const sinEdicion = renderToStaticMarkup(
      createElement(EnhancedIdeaCollaboration, { ...colaboracionBase, role: 'client_viewer' }),
    );
    expect(sinEdicion).toContain('HILO DE DECISIONES');
    expect(sinEdicion).toContain('ENVIAR COMENTARIO');
    expect(sinEdicion).not.toContain('ADJUNTAR ENLACE DE DRIVE');
    expect(sinEdicion).not.toContain('ENTREGA EN GOOGLE DRIVE');
    expect(sinEdicion).not.toMatch(/type="file"/);
    expect(sinEdicion).toMatch(/solo lectura|no puedes subir|no editas/i);

    const conEdicion = renderToStaticMarkup(
      createElement(EnhancedIdeaCollaboration, { ...colaboracionBase, role: 'editor' }),
    );
    expect(conEdicion).toContain('ADJUNTAR ENLACE DE DRIVE');
    expect(conEdicion).toContain('ENTREGA EN GOOGLE DRIVE');
    expect(conEdicion).toMatch(/type="file"/);
  });

  it('IdeaEditor es solo lectura para todo rol fuera de PUEDE_EDITAR, no solo client_viewer', () => {
    const initial = {
      title: 'Título',
      description: '',
      objective: '',
      camera: '',
      talent: '',
      edit: '',
      references: [],
    };
    for (const role of ['client_approver', 'sin_rol', 'rol-desconocido']) {
      const html = renderToStaticMarkup(createElement(IdeaEditor, { ideaId: 'idea-1', role, initial }));
      expect(html, role).not.toContain('EDITAR DATOS');
      expect(html, role).not.toContain('AÑADIR REFERENCIA');
      expect(html, role).toMatch(/lectura|no edita|no puedes corregir/i);
    }

    const editorHtml = renderToStaticMarkup(
      createElement(IdeaEditor, { ideaId: 'idea-1', role: 'editor', initial }),
    );
    expect(editorHtml).toContain('AÑADIR REFERENCIA');
  });
});

describe('updateIdea: vacíos explícitos sin tocar campos omitidos', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('reenvía cadenas vacías y null para limpiar, y no agrega campos omitidos', async () => {
    const llamadas: Array<{ url: string; body: Record<string, unknown> }> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string, init?: RequestInit) => {
        llamadas.push({
          url: String(url),
          body: init?.body ? JSON.parse(String(init.body)) : {},
        });
        return {
          ok: true,
          status: 200,
          json: async () => ({
            success: true,
            actualizado: ['description', 'reference_urls', 'due_at', 'published_url'],
          }),
        } as Response;
      }),
    );

    const resultado = await updateIdea('idea-1', {
      description: '',
      referenceUrls: [],
      dueAt: null,
      publishedUrl: '',
    });

    expect(resultado.error).toBeUndefined();
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0].url).toBe('/api/workspace/update');
    expect(llamadas[0].body).toEqual({
      ideaId: 'idea-1',
      description: '',
      referenceUrls: [],
      dueAt: null,
      publishedUrl: '',
    });
    expect(llamadas[0].body).not.toHaveProperty('objective');
    expect(llamadas[0].body).not.toHaveProperty('title');
  });
});
