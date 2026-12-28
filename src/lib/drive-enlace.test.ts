import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parsearEnlaceDrive, urlExternaSegura } from './drive-enlace';

/**
 * Entrega de contenido ya editado con Google Drive (S3).
 *
 * La validación vive en un parser puro para que la API, la ficha del cliente y
 * la vista de auditoría cuenten exactamente la misma historia: solo se acepta
 * un archivo de Drive (o un Doc/Sheet/Slide) en https, y el iframe usa siempre
 * la URL canónica de vista previa, nunca el enlace crudo.
 */

const ID = '1AbCdEfGhIjKlMnOpQrStUv';

const leer = (ruta: string) => readFileSync(join(process.cwd(), ruta), 'utf8');
const sinComentarios = (ruta: string) =>
  leer(ruta).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');

describe('parsearEnlaceDrive: enlaces válidos', () => {
  it('acepta un archivo de Drive con /view y arma la vista previa canónica', () => {
    const enlace = parsearEnlaceDrive(`https://drive.google.com/file/d/${ID}/view?usp=sharing`);
    expect(enlace).toEqual({
      id: ID,
      tipo: 'file',
      embedUrl: `https://drive.google.com/file/d/${ID}/preview`,
      fallbackUrl: `https://drive.google.com/file/d/${ID}/view`,
    });
  });

  it('acepta /preview y normaliza la URL de respaldo a /view', () => {
    const enlace = parsearEnlaceDrive(`https://drive.google.com/file/d/${ID}/preview`);
    expect(enlace?.embedUrl).toBe(`https://drive.google.com/file/d/${ID}/preview`);
    expect(enlace?.fallbackUrl).toBe(`https://drive.google.com/file/d/${ID}/view`);
  });

  it('acepta drive.google.com/open?id=<id>', () => {
    const enlace = parsearEnlaceDrive(`https://drive.google.com/open?id=${ID}&usp=sharing`);
    expect(enlace).toEqual({
      id: ID,
      tipo: 'file',
      embedUrl: `https://drive.google.com/file/d/${ID}/preview`,
      fallbackUrl: `https://drive.google.com/file/d/${ID}/view`,
    });
  });

  it('acepta Documentos, Hojas y Presentaciones de Google y los convierte a /preview', () => {
    const casos = [
      { recurso: 'document', tipo: 'document' },
      { recurso: 'spreadsheets', tipo: 'spreadsheet' },
      { recurso: 'presentation', tipo: 'presentation' },
    ] as const;
    for (const { recurso, tipo } of casos) {
      const enlace = parsearEnlaceDrive(
        `https://docs.google.com/${recurso}/d/${ID}/edit?usp=sharing`,
      );
      expect(enlace, recurso).toEqual({
        id: ID,
        tipo,
        embedUrl: `https://docs.google.com/${recurso}/d/${ID}/preview`,
        fallbackUrl: `https://docs.google.com/${recurso}/d/${ID}/edit`,
      });
    }
  });

  it('tolera la barra final y el host en mayúsculas', () => {
    const enlace = parsearEnlaceDrive(`https://DRIVE.GOOGLE.COM/file/d/${ID}/view/`);
    expect(enlace?.embedUrl).toBe(`https://drive.google.com/file/d/${ID}/preview`);
  });
});

describe('parsearEnlaceDrive: enlaces rechazados', () => {
  it('rechaza valores vacíos, que no son texto o esquemas peligrosos', () => {
    for (const malo of [
      null,
      undefined,
      '',
      '   ',
      'no soy una url',
      `javascript:alert(1)`,
      `data:text/html,https://drive.google.com/file/d/${ID}/view`,
      `http://drive.google.com/file/d/${ID}/view`,
    ]) {
      expect(parsearEnlaceDrive(malo), String(malo)).toBeNull();
    }
  });

  it('rechaza dominios arbitrarios y hosts que solo lo parecen', () => {
    for (const malo of [
      `https://evil.com/file/d/${ID}/view`,
      `https://drive.google.com.evil.com/file/d/${ID}/view`,
      `https://evil.com/https://drive.google.com/file/d/${ID}/view`,
      `https://www.drive.google.com/file/d/${ID}/view`,
      `https://docs.google.com.evil.com/document/d/${ID}/edit`,
      `https://docs.google.com@evil.com/document/d/${ID}/edit`,
      `https://user:pass@drive.google.com/file/d/${ID}/view`,
      `https://drive.google.com:8443/file/d/${ID}/view`,
    ]) {
      expect(parsearEnlaceDrive(malo), malo).toBeNull();
    }
  });

  it('rechaza carpetas de Drive', () => {
    for (const carpeta of [
      `https://drive.google.com/drive/folders/${ID}`,
      `https://drive.google.com/drive/u/0/folders/${ID}`,
      `https://drive.google.com/folders/${ID}`,
    ]) {
      expect(parsearEnlaceDrive(carpeta), carpeta).toBeNull();
    }
  });

  it('rechaza ids malformados, rutas raras y consultas sin id', () => {
    for (const malo of [
      'https://drive.google.com/file/d/abc/view',
      'https://drive.google.com/file/d/1AbCdEfGhIj%2F..%2F/view',
      'https://drive.google.com/file/d/1Ab%20CdEfGhIj/view',
      'https://drive.google.com/file/d/1AbCdEfGhIj/export',
      'https://drive.google.com/file/d/1AbCdEfGhIj',
      'https://drive.google.com/open?id=abc',
      'https://drive.google.com/open?id=',
      `https://drive.google.com/open?id=${ID}&id=${ID}`,
      'https://drive.google.com/open?foo=bar',
      `https://docs.google.com/document/d/${ID}/export`,
      `https://docs.google.com/folder/d/${ID}/edit`,
      `https://docs.google.com/document/d/${ID}/edit/extra`,
    ]) {
      expect(parsearEnlaceDrive(malo), malo).toBeNull();
    }
  });
});

describe('urlExternaSegura', () => {
  it('solo deja http/https y quita esquemas peligrosos', () => {
    expect(urlExternaSegura('https://drive.google.com/drive/folders/abc')).toBe(
      'https://drive.google.com/drive/folders/abc',
    );
    expect(urlExternaSegura('http://ejemplo.com/x')).toBe('http://ejemplo.com/x');
    for (const malo of ['', '  ', 'javascript:alert(1)', 'data:text/html,hola', 'no es url', 'https://user:pass@drive.google.com/x']) {
      expect(urlExternaSegura(malo), malo).toBeNull();
    }
  });
});

describe('contrato del servidor para registrar una entrega de Drive', () => {
  const ruta = sinComentarios('src/app/api/workspace/[action]/route.ts');

  it('tiene una acción dedicada con rol de edición y comprobación de cliente', () => {
    const inicio = ruta.indexOf("action === 'drive-link'");
    expect(inicio, 'falta la acción drive-link en la ruta').toBeGreaterThan(-1);
    const bloque = ruta.slice(inicio, ruta.indexOf("return error('Acción desconocida.'", inicio));
    expect(bloque).toMatch(/PUEDE_EDITAR\.includes\(role\)/);
    expect(bloque).toMatch(/rr_hub_projects!inner\(slug\)/);
    expect(bloque).toMatch(/slugIdea !== ctx\.proyecto/);
    expect(bloque).toMatch(/parsearEnlaceDrive\(/);
    expect(bloque).toMatch(/stage/);
    expect(bloque).toMatch(/fileName/);
    expect(bloque).toMatch(/versionLabel/);
    expect(bloque).toMatch(/external_url:/);
    expect(bloque).toMatch(/storage_path:\s*null/);
  });

  it('conserva la acción de archivos subidos y su storage_path', () => {
    expect(ruta).toMatch(/action === 'asset'/);
    expect(ruta).toMatch(/storage_path:\s*check\.assetPath/);
  });
});

describe('contrato del cliente y la vista', () => {
  it('workspace-client expone un helper tipado que llama a drive-link', () => {
    const cliente = sinComentarios('src/lib/workspace-client.ts');
    expect(cliente).toMatch(/export async function attachDriveLink\(/);
    expect(cliente).toContain("postWorkspaceAction('drive-link'");
    expect(cliente).toMatch(/externalUrl:\s*input\.externalUrl/);
    expect(cliente).toMatch(/stage:\s*input\.stage/);
    expect(cliente).toMatch(/fileName:\s*input\.fileName/);
    expect(cliente).toMatch(/versionLabel:\s*input\.versionLabel/);
  });

  it('la colaboración ofrece el formulario sin quitar la subida ni los comentarios', () => {
    const collab = leer('src/components/collaboration-enhanced.tsx');
    expect(collab).toMatch(/import[\s\S]*attachDriveLink[\s\S]*from '@\/lib\/workspace-client'/);
    expect(collab).toContain('onSubmit={submitDriveLink}');
    expect(collab).toContain('attachDriveLink({');
    expect(collab).toContain('uploadAsset({');
    expect(collab).toContain('addComment({');
  });

  it('DrivePreview usa el parser y la URL canónica, nunca el enlace crudo como src', () => {
    const componente = leer('src/components/drive-preview.tsx');
    expect(componente).toContain('parsearEnlaceDrive');
    expect(componente).toContain('urlExternaSegura');
    expect(componente).toMatch(/src=\{enlace\.embedUrl\}/);
    expect(componente).toMatch(/href=\{enlace\.fallbackUrl\}/);
    expect(componente).not.toMatch(/<iframe[^>]*src=\{url\}/);
    expect(componente).toMatch(/<iframe/);
    expect(componente).toMatch(/title=/);
    expect(componente).toMatch(/loading="lazy"/);
    expect(componente).toMatch(/referrerPolicy="strict-origin-when-cross-origin"/);
    expect(componente).not.toMatch(/access_token|Bearer|driveToken/i);
  });

  it('las dos fichas muestran la última entrega externa y la auditoría es solo lectura', () => {
    const ficha = leer('src/app/[projectSlug]/ideas/[ideaId]/page.tsx');
    const auditoria = leer('src/app/audit/[projectSlug]/ideas/[ideaId]/page.tsx');
    for (const pagina of [ficha, auditoria]) {
      expect(pagina).toMatch(/import \{ DrivePreview \} from '@\/components\/drive-preview'/);
      expect(pagina).toMatch(/<DrivePreview/);
      expect(pagina).toContain('externalUrl');
    }
    expect(auditoria).not.toContain('attachDriveLink');
  });

  it('data.ts expone external_url en las lecturas de assets', () => {
    const data = leer('src/lib/data.ts');
    const getAssets = data.slice(data.indexOf('export async function getAssets('), data.indexOf('export async function getTimeline('));
    const getAudit = data.slice(data.indexOf('export async function getAuditAssets('), data.indexOf('export async function getComentarios('));
    expect(getAssets).toMatch(/externalUrl:\s*\(f\.external_url/);
    expect(getAudit).toMatch(/externalUrl:\s*\(row\.external_url/);
  });

  it('la referencia de Drive usa el mismo parser exacto y deja de usar el regex flojo', () => {
    const bloque = leer('src/components/reference-with-brief.tsx');
    expect(bloque).toContain("from '@/lib/drive-enlace'");
    expect(bloque).toContain('parsearEnlaceDrive');
    expect(bloque).not.toMatch(/drive\.google\.com\\\/\(\?:file\\\/d/);
    expect(bloque).not.toMatch(/function driveEmbed\(url: string\) \{ const match/);
  });

  it('ReferenceEmbed reconoce Drive sin esperar el postMessage de Instagram', () => {
    const embed = leer('src/components/reference-embed.tsx');
    expect(embed).toMatch(/esPreviewDrive|parsearEnlaceDrive/);
    expect(embed).toMatch(/drive\.google\.com|docs\.google\.com/);
    expect(embed).toMatch(/addEventListener\('load'/);
  });
});
