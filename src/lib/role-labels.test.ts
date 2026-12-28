import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  PUEDE_COMENTAR,
  PUEDE_EDITAR,
  PUEDE_ESCRIBIR_GUION,
  ROLE_KEYS,
} from './flow';
import {
  ROLE_CAPACIDADES,
  ROLE_ETIQUETAS,
  capacidadesDeRol,
  esRolEditable,
  etiquetaDeRol,
  normalizarRolVisible,
  puedeComentar,
  puedeEscribirGuion,
} from './role-labels';

const RAIZ = join(__dirname, '..', '..');
const leer = (rel: string) => readFileSync(join(RAIZ, rel), 'utf8');

const CANONICOS = [...ROLE_KEYS, 'sin_rol'] as const;

const mocks = vi.hoisted(() => ({
  getProject: vi.fn(),
  getProjects: vi.fn(),
  driveDelProyecto: vi.fn(),
  getIdea: vi.fn(),
  getVotos: vi.fn(),
  getPresencia: vi.fn(),
  getEquipoVotante: vi.fn(),
  getComentarios: vi.fn(),
  getAssets: vi.fn(),
  getTimeline: vi.fn(),
  getCoverDelAnuncio: vi.fn(),
  getProfileName: vi.fn(),
  getAuditProject: vi.fn(),
  getAuditIdea: vi.fn(),
  getAuditTimeline: vi.fn(),
  getAuditComments: vi.fn(),
  getAuditAssets: vi.fn(),
  rolEnProyecto: vi.fn(),
  leerEventosMaterial: vi.fn(),
  credencialesDriveListas: vi.fn(),
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  MaterialPanel: vi.fn((_props?: Record<string, unknown>) => null),
  EnhancedIdeaCollaboration: vi.fn((_props?: Record<string, unknown>) => null),
  ScriptEditor: vi.fn((_props?: Record<string, unknown>) => null),
  IdeaVoting: vi.fn((_props?: Record<string, unknown>) => null),
  IdeaEditor: vi.fn((_props?: Record<string, unknown>) => null),
  IdeaActions: vi.fn((_props?: Record<string, unknown>) => null),
}));

vi.mock('next/navigation', () => ({
  notFound: mocks.notFound,
  useRouter: () => ({ refresh: vi.fn() }),
}));

vi.mock('@/lib/data', () => ({
  getProject: mocks.getProject,
  getProjects: mocks.getProjects,
  driveDelProyecto: mocks.driveDelProyecto,
  getIdea: mocks.getIdea,
  getProfileName: mocks.getProfileName,
  getVotos: mocks.getVotos,
  getPresencia: mocks.getPresencia,
  getEquipoVotante: mocks.getEquipoVotante,
  getComentarios: mocks.getComentarios,
  getAssets: mocks.getAssets,
  getTimeline: mocks.getTimeline,
  getCoverDelAnuncio: mocks.getCoverDelAnuncio,
  getAuditProject: mocks.getAuditProject,
  getAuditIdea: mocks.getAuditIdea,
  getAuditTimeline: mocks.getAuditTimeline,
  getAuditComments: mocks.getAuditComments,
  getAuditAssets: mocks.getAuditAssets,
}));

vi.mock('@/lib/project-guard', () => ({ rolEnProyecto: mocks.rolEnProyecto }));
vi.mock('@/lib/material-server', () => ({ leerEventosMaterial: mocks.leerEventosMaterial }));
vi.mock('@/lib/drive', () => ({ credencialesDriveListas: mocks.credencialesDriveListas }));
vi.mock('@/components/material-panel', () => ({ MaterialPanel: mocks.MaterialPanel }));
vi.mock('@/components/status-badge', () => ({ StatusBadge: () => null, STATUS_ICON: {} }));
vi.mock('@/components/idea-actions', () => ({ IdeaActions: mocks.IdeaActions }));
vi.mock('@/components/collaboration-enhanced', () => ({
  EnhancedIdeaCollaboration: mocks.EnhancedIdeaCollaboration,
}));
vi.mock('@/components/assign-owner', () => ({ AssignOwner: () => null }));
vi.mock('@/components/idea-editor', () => ({ IdeaEditor: mocks.IdeaEditor }));
vi.mock('@/components/idea-voting', () => ({ IdeaVoting: mocks.IdeaVoting }));
vi.mock('@/components/presencia-equipo', () => ({ PanelPresencia: () => null }));
vi.mock('@/components/selector-perfil', () => ({ SelectorPerfil: () => null }));
vi.mock('@/components/reference-with-brief', () => ({ ReferenceWithBrief: () => null }));
vi.mock('@/components/drive-preview', () => ({ DrivePreview: () => null }));
vi.mock('@/components/ui/idea-cover-frame', () => ({ IdeaCoverFrame: () => null }));
vi.mock('@/components/idea-origen', () => ({ IdeaOrigenChip: () => null }));
vi.mock('@/components/breadcrumbs', () => ({ Breadcrumbs: () => null }));
vi.mock('@/components/production-pipeline', () => ({ ProductionPipeline: () => null }));
vi.mock('@/components/script-editor', () => ({ ScriptEditor: mocks.ScriptEditor }));
vi.mock('@/components/ui/chips', () => ({ Chip: () => null }));
vi.mock('@/components/ui/cover', () => ({ formatOf: () => ({ icon: 'play', label: 'REEL' }) }));
vi.mock('@/components/ui/meter', () => ({
  PhaseRail: () => null,
  BriefRail: () => null,
  briefState: () => [{ done: true }],
}));
vi.mock('@/components/ui/preview', () => ({ PublicationPreview: () => null }));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@/components/panel-faltan', () => ({ PanelFaltan: () => null }));
vi.mock('@/components/ui/icons', () => ({ Icon: () => null }));

const IDEA = {
  id: 'idea-1',
  code: 'O1',
  title: 'IDEA CORE VISIBLE',
  description: 'Descripción de la pieza',
  objective: 'Objetivo',
  camera: 'Cámara',
  talent: 'Talento',
  edit: 'Edición',
  status: 'voting',
  content_type: 'organic',
  category: 'Reel',
  reference_url: 'https://www.instagram.com/reel/abc/',
  reference_urls: ['https://www.instagram.com/reel/abc/'],
  script_content: 'GUION CORE',
  due_at: null,
  updated_at: '2026-10-01T00:00:00.000Z',
  created_at: '2026-10-01T00:00:00.000Z',
  ad_id: 'ad-1',
  cover_asset: null,
};

function prepararMocksBase() {
  vi.clearAllMocks();

  mocks.getProject.mockResolvedValue({
    project: {
      id: 'proj-1',
      name: 'C2LS',
      slug: 'c2ls',
      drive_folder_id: 'folder-1',
      drive_shared_drive_id: null,
    },
  });
  mocks.getProjects.mockResolvedValue({
    projects: [{ id: 'proj-1', slug: 'c2ls', name: 'C2LS' }],
  });
  mocks.driveDelProyecto.mockReturnValue({ drive_folder_id: 'folder-1', drive_shared_drive_id: null });
  mocks.leerEventosMaterial.mockResolvedValue([]);
  mocks.credencialesDriveListas.mockReturnValue('listo');
  mocks.rolEnProyecto.mockResolvedValue({
    rol: 'editor',
    email: 'ana@equipo.co',
    puedeEscribir: true,
    puedeAprobar: false,
    via: 'session',
  });

  mocks.getIdea.mockResolvedValue(IDEA);
  mocks.getVotos.mockResolvedValue({ aFavor: 2, enContra: 1, total: 3, detalle: ['yes', 'yes', 'no'] });
  mocks.getPresencia.mockResolvedValue([]);
  mocks.getEquipoVotante.mockResolvedValue([{ email: 'ana@equipo.co', nombre: 'Ana' }]);
  mocks.getComentarios.mockResolvedValue([
    { id: 'c1', text: 'COMENTARIO VIVO', author: 'Ana', role: 'colaboracion', createdAt: '', resolved: false },
  ]);
  mocks.getAssets.mockResolvedValue([
    { id: 'a1', name: 'ASSET VIVO', kind: 'image/png', stage: 'edit_final', version: 'v1', createdAt: '', url: null, externalUrl: null },
  ]);
  mocks.getTimeline.mockResolvedValue([
    { id: 't1', status: 'voting', actor: 'Ana', note: 'TIMELINE VIVO', createdAt: '' },
  ]);
  mocks.getCoverDelAnuncio.mockResolvedValue('https://cdn.example/portada.jpg');
  mocks.getProfileName.mockResolvedValue({ full_name: 'Ana', email: 'ana@equipo.co' });
  mocks.getAuditProject.mockResolvedValue({ id: 'proj-1', name: 'C2LS', slug: 'c2ls' });
  mocks.getAuditIdea.mockResolvedValue(IDEA);
  mocks.getAuditTimeline.mockResolvedValue([
    { id: 't1', status: 'voting', actor: 'Ana', note: 'AUDIT TIMELINE VIVO', createdAt: '2026-10-01T00:00:00.000Z' },
  ]);
  mocks.getAuditComments.mockResolvedValue([
    { id: 'c1', author: 'Ana', role: 'EQUIPO', body: 'AUDIT COMENTARIO VIVO', resolved: false, createdAt: '' },
  ]);
  mocks.getAuditAssets.mockResolvedValue([
    { id: 'a1', name: 'AUDIT ASSET VIVO', stage: 'edit_final', version: 'v1', createdAt: '', externalUrl: null },
  ]);
}

beforeEach(() => {
  prepararMocksBase();
});

describe('etiquetas y capacidades canónicas de rol', () => {
  it('usa solo los RoleKey canónicos más sin_rol, sin creative ni client_editor', () => {
    expect(Object.keys(ROLE_ETIQUETAS).sort()).toEqual([...CANONICOS].sort());
    expect(Object.keys(ROLE_CAPACIDADES).sort()).toEqual([...CANONICOS].sort());
    expect(Object.keys(ROLE_ETIQUETAS)).not.toContain('creative');
    expect(Object.keys(ROLE_ETIQUETAS)).not.toContain('client_editor');
    expect(Object.keys(ROLE_CAPACIDADES)).not.toContain('creative');
    expect(Object.keys(ROLE_CAPACIDADES)).not.toContain('client_editor');
  });

  it('todos los roles canónicos tienen etiqueta y sin_rol no tiene capacidades', () => {
    for (const rol of ROLE_KEYS) {
      expect(etiquetaDeRol(rol).trim()).not.toBe('');
      expect(capacidadesDeRol(rol).length).toBeGreaterThan(0);
    }
    expect(etiquetaDeRol('sin_rol').trim()).not.toBe('');
    expect(capacidadesDeRol('sin_rol')).toEqual([]);
  });

  it('las capacidades de edición, guion y comentario salen de las listas de flow.ts', () => {
    for (const rol of CANONICOS) {
      const caps = capacidadesDeRol(rol);
      const clave = rol as (typeof CANONICOS)[number];
      expect(esRolEditable(clave), clave).toBe((PUEDE_EDITAR as readonly string[]).includes(clave));
      expect(caps.includes('Crear y editar piezas'), clave).toBe(esRolEditable(clave));
      expect(caps.includes('Subir archivos y adjuntar entregas de Drive'), clave).toBe(esRolEditable(clave));
      expect(puedeEscribirGuion(clave), clave).toBe((PUEDE_ESCRIBIR_GUION as readonly string[]).includes(clave));
      expect(caps.includes('Escribir y versionar el guion'), clave).toBe(puedeEscribirGuion(clave));
      expect(puedeComentar(clave), clave).toBe((PUEDE_COMENTAR as readonly string[]).includes(clave));
      expect(caps.includes('Comentar en el hilo'), clave).toBe(puedeComentar(clave));
    }
  });

  it('el cliente aprueba pero no edita, y los roles desconocidos no heredan permisos', () => {
    expect(capacidadesDeRol('client_approver')).toContain('Aprobar o rechazar ideas y guiones');
    expect(capacidadesDeRol('client_approver')).not.toContain('Crear y editar piezas');
    expect(capacidadesDeRol('client_approver')).not.toContain('Escribir y versionar el guion');
    expect(capacidadesDeRol('client_viewer')).toContain('Leer ideas y fichas');
    expect(capacidadesDeRol('client_viewer')).not.toContain('Crear y editar piezas');

    for (const raro of ['creative', 'client_editor', 'rol-inventado', '', null, undefined]) {
      expect(normalizarRolVisible(raro)).toBe('sin_rol');
      expect(etiquetaDeRol(raro)).toBe(etiquetaDeRol('sin_rol'));
      expect(capacidadesDeRol(raro)).toEqual([]);
      expect(esRolEditable(raro)).toBe(false);
      expect(puedeEscribirGuion(raro)).toBe(false);
    }
  });

  it('el perfil usa el módulo canónico y ya no tiene claves viejas', () => {
    const perfil = leer('src/app/[projectSlug]/perfil/page.tsx');
    expect(perfil).toMatch(/from '@\/lib\/role-labels'/);
    expect(perfil).not.toMatch(/\bcreative\s*:/);
    expect(perfil).not.toMatch(/\bclient_editor\s*:/);
    expect(perfil).not.toContain("Aprobar y rechazar', 'Editar contenido'");
  });
});

describe('la página de material resuelve el rol antes de tocar datos', () => {
  async function renderMaterialPage() {
    const { default: MaterialPage } = await import('@/app/[projectSlug]/material/page');
    const element = await MaterialPage({ params: Promise.resolve({ projectSlug: 'c2ls' }) });
    return renderToStaticMarkup(element);
  }

  it('un client_viewer recibe un mensaje de solo lectura sin auditoría, Drive ni panel', async () => {
    mocks.rolEnProyecto.mockResolvedValue({
      rol: 'client_viewer',
      email: null,
      puedeEscribir: false,
      puedeAprobar: false,
      via: 'sin-sesion',
    });

    const html = await renderMaterialPage();

    expect(mocks.rolEnProyecto).toHaveBeenCalledWith('proj-1');
    expect(mocks.leerEventosMaterial).not.toHaveBeenCalled();
    expect(mocks.credencialesDriveListas).not.toHaveBeenCalled();
    expect(mocks.driveDelProyecto).not.toHaveBeenCalled();
    expect(mocks.MaterialPanel).not.toHaveBeenCalled();
    expect(html).toMatch(/material/i);
    expect(html).toMatch(/solo lectura|no tienes acceso|no edita/i);
  });

  it('un editor sí recibe el panel con la configuración de Drive', async () => {
    await renderMaterialPage();

    expect(mocks.leerEventosMaterial).toHaveBeenCalled();
    expect(mocks.credencialesDriveListas).toHaveBeenCalled();
    expect(mocks.driveDelProyecto).toHaveBeenCalled();
    const props = mocks.MaterialPanel.mock.calls[0]?.[0];
    expect(props).toEqual(
      expect.objectContaining({
        cliente: 'c2ls',
        driveFolderId: 'folder-1',
        sharedDriveId: null,
      }),
    );
  });
});

describe('la colaboración decide los comentarios por rol canónico', () => {
  async function renderColaboracion(role: string | undefined) {
    const { EnhancedIdeaCollaboration } = await vi.importActual<
      typeof import('@/components/collaboration-enhanced')
    >('@/components/collaboration-enhanced');
    return renderToStaticMarkup(
      createElement(EnhancedIdeaCollaboration, {
        projectSlug: 'c2ls',
        ideaId: 'idea-1',
        comentariosIniciales: [],
        assetsIniciales: [],
        timelineInicial: [],
        equipo: [{ email: 'equipo@rr.co', nombre: 'Equipo' }],
        role,
      }),
    );
  }

  it('habilita comentar a todos los roles de PUEDE_COMENTAR, incluso sin correo en equipo', async () => {
    for (const rol of PUEDE_COMENTAR) {
      const html = await renderColaboracion(rol);
      expect(html, rol).toContain('ENVIAR COMENTARIO');
      expect(html, rol).not.toMatch(/Elige con qué perfil del equipo comentas/i);
      expect(html, rol).not.toMatch(/no puede comentar/i);
    }
  });

  it('bloquea el comentario a roles fuera de PUEDE_COMENTAR o desconocidos', async () => {
    for (const rol of ['sin_rol', 'rol-inventado', undefined]) {
      const html = await renderColaboracion(rol);
      expect(html, String(rol)).toMatch(/no puede comentar|no tienes permiso|sin permiso/i);
      expect(html, String(rol)).toMatch(/<button[^>]*disabled/);
    }
  });

  it('ya no usa la lista de correos del equipo como permiso de comentario', () => {
    const comp = leer('src/components/collaboration-enhanced.tsx');
    const codigo = comp.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    expect(codigo).not.toMatch(/esDelEquipo/);
    expect(codigo).toMatch(/puedeComentar\(role\)/);
    expect(codigo).toContain('SelectorPerfil');
  });
});

describe('la ficha conserva los datos que sí llegaron', () => {
  async function renderIdeaPage() {
    const { default: IdeaDetail } = await import('@/app/[projectSlug]/ideas/[ideaId]/page');
    const element = await IdeaDetail({
      params: Promise.resolve({ projectSlug: 'c2ls', ideaId: 'idea-1' }),
    });
    return renderToStaticMarkup(element);
  }

  it('si falla la presencia, el resto de los datos auxiliares sigue en la ficha', async () => {
    mocks.getPresencia.mockRejectedValue(new Error('presencia caída'));

    const html = await renderIdeaPage();

    expect(html).toContain('IDEA CORE VISIBLE');
    const collab = mocks.EnhancedIdeaCollaboration.mock.calls[0]?.[0];
    expect(collab).toEqual(
      expect.objectContaining({
        role: 'editor',
        comentariosIniciales: [expect.objectContaining({ text: 'COMENTARIO VIVO' })],
        assetsIniciales: [expect.objectContaining({ name: 'ASSET VIVO' })],
        timelineInicial: [expect.objectContaining({ note: 'TIMELINE VIVO' })],
        equipo: [{ email: 'ana@equipo.co', nombre: 'Ana' }],
      }),
    );
    const voting = mocks.IdeaVoting.mock.calls[0]?.[0];
    expect(voting).toEqual(
      expect.objectContaining({
        inicial: expect.objectContaining({ aFavor: 2, enContra: 1 }),
      }),
    );
    const script = mocks.ScriptEditor.mock.calls[0]?.[0];
    expect(script).toEqual(
      expect.objectContaining({ initialScript: 'GUION CORE', role: 'editor' }),
    );
  });

  it('cada lectura auxiliar puede fallar sin tumbar la ficha ni ocultar la idea', async () => {
    const fallas = [
      ['getVotos', mocks.getVotos],
      ['getPresencia', mocks.getPresencia],
      ['getEquipoVotante', mocks.getEquipoVotante],
      ['getComentarios', mocks.getComentarios],
      ['getAssets', mocks.getAssets],
      ['getTimeline', mocks.getTimeline],
      ['getCoverDelAnuncio', mocks.getCoverDelAnuncio],
    ] as const;

    for (const [nombre, fn] of fallas) {
      fn.mockRejectedValueOnce(new Error(`${nombre} caído`));
      const html = await renderIdeaPage();
      expect(html, nombre).toContain('IDEA CORE VISIBLE');
    }
  });

  it('si todas las lecturas auxiliares fallan, la idea y su guion siguen pintándose', async () => {
    mocks.getVotos.mockRejectedValue(new Error('votos'));
    mocks.getPresencia.mockRejectedValue(new Error('presencia'));
    mocks.getEquipoVotante.mockRejectedValue(new Error('equipo'));
    mocks.getComentarios.mockRejectedValue(new Error('comentarios'));
    mocks.getAssets.mockRejectedValue(new Error('assets'));
    mocks.getTimeline.mockRejectedValue(new Error('timeline'));
    mocks.getCoverDelAnuncio.mockRejectedValue(new Error('cover'));

    const html = await renderIdeaPage();

    expect(html).toContain('IDEA CORE VISIBLE');
    const script = mocks.ScriptEditor.mock.calls.at(-1)?.[0];
    expect(script).toEqual(
      expect.objectContaining({ initialScript: 'GUION CORE' }),
    );
  });
});

describe('la ficha de auditoría también degrada por lectura', () => {
  async function renderAuditPage() {
    const { default: AuditIdeaDetail } = await import(
      '@/app/audit/[projectSlug]/ideas/[ideaId]/page'
    );
    const element = await AuditIdeaDetail({
      params: Promise.resolve({ projectSlug: 'c2ls', ideaId: 'idea-1' }),
    });
    return renderToStaticMarkup(element);
  }

  it('si falla una lectura auxiliar conserva la idea y los datos que sí llegaron', async () => {
    mocks.getAuditAssets.mockRejectedValueOnce(new Error('assets caídos'));

    const html = await renderAuditPage();

    expect(html).toContain('IDEA CORE VISIBLE');
    expect(html).toContain('AUDIT COMENTARIO VIVO');
    expect(html).toContain('AUDIT TIMELINE VIVO');
    expect(html).toContain('SIN ARCHIVOS CARGADOS');
  });

  it('cada lectura auxiliar puede fallar sin tumbar la ficha de auditoría', async () => {
    const fallas = [
      ['getAuditTimeline', mocks.getAuditTimeline],
      ['getAuditComments', mocks.getAuditComments],
      ['getAuditAssets', mocks.getAuditAssets],
    ] as const;

    for (const [nombre, fn] of fallas) {
      fn.mockRejectedValueOnce(new Error(`${nombre} caído`));
      const html = await renderAuditPage();
      expect(html, nombre).toContain('IDEA CORE VISIBLE');
    }
  });
});

describe('mensaje del GET de presencia', () => {
  it('habla del acceso actual por cookie firmada y no del código de cliente', () => {
    const ruta = leer('src/app/api/presencia/route.ts');
    const get = ruta.slice(ruta.indexOf('export async function GET'));
    expect(get).not.toContain('código de tu cliente');
    expect(get).toMatch(/acceso|sesión firmada|cookie firmada|perfil/i);
  });
});
