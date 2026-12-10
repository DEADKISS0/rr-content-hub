import { NextResponse } from 'next/server';
import { createServiceClient } from '@/lib/supabase/service';
import { quienEs } from '@/lib/quien-es';
import { rolEnProyecto } from '@/lib/project-guard';
import { strategyQaEnvironment } from '@/lib/strategy/qa-environment';
import { readStrategyQaSession } from '@/lib/strategy/qa-session';
import { canvasTree } from '@/lib/strategy/canvas';
import { phaseOneTree } from '@/lib/strategy/tree';
import { workshopEnabled, workshopPermission } from '@/lib/strategy-workshop';

type Context = { params: Promise<{ projectSlug: string }> };
const response = (data: unknown, status = 200) => NextResponse.json(data, {
  status, headers: { 'Cache-Control': 'private, no-store' },
});
const denied = () => response({ error: 'No tienes acceso a esta estrategia.' }, 403);

async function context(request:Request,{ params }: Context) {
  const { projectSlug } = await params;
  if (!workshopEnabled(process.env, projectSlug)) return { error: response({ error: 'El taller aún no está habilitado aquí.' }, 404) };
  const qa = strategyQaEnvironment();
  const session = qa ? readStrategyQaSession(request,projectSlug) : await quienEs();
  if (!session || session.proyecto !== projectSlug) return { error: denied() };
  const db = await createServiceClient();
  if (!db) return { error: response({ error: 'El guardado no está disponible.' }, 503) };
  const project = await db.from('rr_hub_projects').select('id').eq('slug', projectSlug).maybeSingle();
  if (project.error || !project.data) return { error: denied() };
  const role = qa
    ? (await db.rpc('rr_hub_role_for',{p_project_id:project.data.id,p_email:session.email})).data
    : (await rolEnProyecto(project.data.id)).rol;
  const permissions = workshopPermission(role ?? 'sin_rol');
  if (!permissions.read) return { error: denied() };
  return { db, id: project.data.id, email: session.email, permissions };
}

export async function GET(request: Request, route: Context) {
  const ctx = await context(request,route);
  if (ctx.error) return ctx.error;
  const view = new URL(request.url).searchParams.get('view');
  const canvas = view === 'canvas' || view === 'canvas2';
  const result = canvas ? await ctx.db.rpc(view === 'canvas2' ? 'rr_hub_read_strategy_phase_two' : 'rr_hub_read_strategy_canvas', {p_project_id:ctx.id,p_email:ctx.email})
    : await ctx.db.rpc('rr_hub_read_strategy_tree', {p_project_id:ctx.id});
  if (result.error) return response({ error: 'No se pudo cargar la estrategia.' }, 503);
  const parsed = (canvas ? canvasTree : phaseOneTree).safeParse(result.data);
  if (!parsed.success) return response({ error: 'No se pudo cargar la estrategia.' }, 503);
  return response({ ...parsed.data, canEdit: ctx.permissions.write });
}

export async function PUT(request: Request, route: Context) {
  if (request.headers.get('sec-fetch-site') === 'cross-site') return denied();
  if (!request.headers.get('content-type')?.startsWith('application/json')) return response({ error: 'Envía JSON.' }, 415);
  if (Number(request.headers.get('content-length')) > 450_000) return response({ error: 'El borrador pesa demasiado.' }, 413);
  const ctx = await context(request,route);
  if (ctx.error) return ctx.error;
  if (!ctx.permissions.write) return denied();
  const raw = await request.text().catch(() => '');
  if (raw.length > 450_000) return response({ error: 'El borrador pesa demasiado.' }, 413);
  let json: unknown;
  try { json = JSON.parse(raw); } catch { return response({ error: 'El borrador no se pudo leer.' }, 400); }
  const view = new URL(request.url).searchParams.get('view');
  const canvas = view === 'canvas' || view === 'canvas2';
  const draft = (canvas ? canvasTree : phaseOneTree).safeParse(json);
  if (!draft.success) return response({ error: draft.error.issues[0]?.message ?? 'Revisa el borrador.' }, 400);
  const { data, error } = await ctx.db.rpc(view === 'canvas2' ? 'rr_hub_save_strategy_phase_two' : canvas ? 'rr_hub_save_strategy_canvas' : 'rr_hub_save_strategy_tree', {
    p_project_id: ctx.id, p_email: ctx.email,
    p_expected: draft.data.revision, p_tree: draft.data,
  });
  if (error) return response({ error: 'No se pudo guardar. Tus cambios siguen en pantalla.' }, 503);
  if (data?.status === 'conflict') return response({ error: 'Alguien guardó otra versión. Copia tus cambios antes de recargar.' }, 409);
  if (data?.status !== 'saved' || !Number.isInteger(data.revision)) return denied();
  return response({ revision: data.revision });
}
