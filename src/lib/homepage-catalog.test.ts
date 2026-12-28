import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { etiquetaDeRol } from './role-labels';

const mocks = vi.hoisted(() => ({
  quienEs: vi.fn(),
  getClientesDeLaPersona: vi.fn(),
  getIdeas: vi.fn(),
}));

vi.mock('@/lib/quien-es', () => ({ quienEs: mocks.quienEs }));
vi.mock('@/lib/data', () => ({
  getClientesDeLaPersona: mocks.getClientesDeLaPersona,
  getIdeas: mocks.getIdeas,
}));
vi.mock('next/link', () => ({
  default: ({
    href,
    children,
    ...props
  }: { href: string; children?: ReactNode; [key: string]: unknown }) =>
    createElement('a', { href, ...props }, children),
}));

const CLIENTES = [
  {
    id: 'proj-1',
    slug: 'c2ls',
    name: 'C2LS',
    client_name: 'C2LS',
    brand_primary_color: null,
    description: null,
    rol: 'editor',
  },
  {
    id: 'proj-2',
    slug: 'mas-marcas',
    name: 'MÁS MARCAS',
    client_name: 'MÁS MARCAS',
    brand_primary_color: null,
    description: null,
    rol: 'client_approver',
  },
  {
    id: 'proj-3',
    slug: 'pesquera-oro-del-mar',
    name: 'PESQUERA ORO DEL MAR',
    client_name: 'PESQUERA ORO DEL MAR',
    brand_primary_color: null,
    description: null,
    rol: 'client_viewer',
  },
];

async function renderHome() {
  const { default: Home } = await import('@/app/page');
  const element = await Home();
  return renderToStaticMarkup(element);
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.quienEs.mockResolvedValue(null);
  mocks.getClientesDeLaPersona.mockResolvedValue({
    abiertos: CLIENTES,
    cerrados: [],
    actual: null,
  });
  mocks.getIdeas.mockResolvedValue([]);
});

describe('la portada solo habla del catálogo activo', () => {
  it('no renderiza clientes ocultos ni sus rutas directas', async () => {
    const html = await renderHome();

    expect(html).not.toMatch(/wundeer/i);
    expect(html).not.toMatch(/candilejas/i);
    expect(html).not.toMatch(/\/wundeer|\/candilejas/i);
  });

  it('muestra la etiqueta canónica de cada rol y ninguna clave cruda', async () => {
    const html = await renderHome();

    for (const cliente of CLIENTES) {
      expect(html, cliente.rol).toContain(etiquetaDeRol(cliente.rol));
    }
    expect(html).not.toMatch(
      /\b(OWNER|CREATOR|CAMERA|MODEL|EDITOR|PUBLISHER|MEDIA_BUYER|CLIENT_APPROVER|CLIENT_VIEWER)\b/,
    );
  });
});
