import type { MetadataRoute } from 'next';

/** El hub es una herramienta interna: nada se indexa (auditoría 2026-12-14). */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
