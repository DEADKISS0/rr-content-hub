import { updateSession } from '@/lib/supabase/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import { strategyQaEnvironment, strategyQaRequested } from '@/lib/strategy/qa-environment';

export function proxy(request: NextRequest) {
  if (strategyQaRequested()) {
    const qa=strategyQaEnvironment();
    if(!qa)return new NextResponse('Vista previa sin base aislada.',{status:503});
    const path=request.nextUrl.pathname;
    // Strategy QA is isolated. The ordinary publishing, upload and integration routes
    // must not inherit credentials from the parent project during this pilot.
    if(path.startsWith('/api/')&&path!=='/api/strategy-qa-session'&&path!==`/api/strategy-tree/${qa.slug}`)
      return new NextResponse('Esta vista previa solo habilita Estrategia.',{status:404});
    if(path==='/'||path==='/entrar')return NextResponse.redirect(new URL(`/${qa.slug}/estrategia`,request.url));
    const base=`/${qa.slug}`;
    const staticAsset=path==='/favicon.ico'||path==='/manifest.webmanifest'||
      ['/app/','/brand/','/fonts/','/icons/','/logos/'].some(prefix=>path.startsWith(prefix));
    const isolatedPage=path===base||path.startsWith(base+'/');
    if(!isolatedPage&&!staticAsset&&path!=='/api/strategy-qa-session'&&path!==`/api/strategy-tree/${qa.slug}`)
      return new NextResponse('Esta vista previa está limitada a la marca de prueba.',{status:404});
    const res=NextResponse.next();
    res.headers.set('X-Robots-Tag','noindex, nofollow');
    return res;
  }
  return updateSession(request);
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico).*)']};
