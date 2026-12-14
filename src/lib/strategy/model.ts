import { z } from 'zod';
import rawSeed from './pesquera-seed.json';

export const SALES_CHANNELS = ['detal', 'mayorista'] as const;
export const STRATEGY_STATES = ['idea', 'en_produccion', 'publicada', 'en_prueba', 'funciono', 'no_funciono', 'reintentar'] as const;
export const TEST_RESULTS = ['funciono', 'no_funciono', 'inconcluso'] as const;

const text = (max: number) => z.string().trim().max(max);
const title = text(160).min(1);
const details = text(4_000);

export const business = z.strictObject({
  name: title, business_type: text(160), sales_channel: z.enum([...SALES_CHANNELS, 'ambos']),
  location: text(160), value_proposition: details, notes: details,
});
export const segment = z.strictObject({
  name: title, channel: z.enum(SALES_CHANNELS), description: details,
  age_range: text(120).optional(), occupation: text(160).optional(), location: text(160).optional(),
  decision_power: text(160).optional(), purchase_frequency: text(160).optional(),
  approx_ticket: text(120).optional(), content_channels: z.array(text(40)).max(12),
});
export const pain = z.strictObject({
  title, description: details.optional(), intensity: z.enum(['baja', 'media', 'alta']).nullable(),
  frequency: text(160).optional(), purchase_stage: z.enum(['descubrimiento', 'consideracion', 'decision', 'recompra']).nullable(),
  evidence: details.optional(),
});
export const idea = z.strictObject({
  title, hook: details, format: text(80), channel: text(80), cta: text(160),
  state: z.enum(STRATEGY_STATES).default('idea'),
});
const metric = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER).nullable().optional();
export const experiment = z.strictObject({
  hypothesis: details, platform: text(80), produced_on: z.iso.date().nullable().optional(),
  tested_on: z.iso.date().nullable().optional(), reach: metric, views: metric,
  retention_pct: z.number().min(0).max(100).nullable().optional(),
  saves: metric, shares: metric, comments: metric, leads: metric, sales: metric,
  result: z.enum(TEST_RESULTS).nullable(), learning: details.optional(), next_action: details,
}).refine(input => !input.result || !!input.tested_on, 'Registra una fecha de prueba antes de concluir.');

const key = z.string().regex(/^[a-z][a-z0-9-]*$/).max(100);
export const strategySeed = z.strictObject({
  example: z.literal(true),
  business,
  segments: z.array(segment.extend({ key })),
  pains: z.array(pain.extend({ key, segment: key })),
  ideas: z.array(idea.extend({ key, pain: key })),
  tests: z.array(experiment.safeExtend({ idea: key })),
}).superRefine((data, ctx) => {
  const segments = new Set(data.segments.map(x => x.key));
  const pains = new Set(data.pains.map(x => x.key));
  const ideas = new Set(data.ideas.map(x => x.key));
  const issue = (path: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path, message });
  if (segments.size !== data.segments.length) issue(['segments'], 'Identificadores de segmento repetidos.');
  if (pains.size !== data.pains.length) issue(['pains'], 'Identificadores de dolor repetidos.');
  if (ideas.size !== data.ideas.length) issue(['ideas'], 'Identificadores de idea repetidos.');
  data.pains.forEach((row, i) => { if (!segments.has(row.segment)) issue(['pains', i, 'segment'], 'Segmento inexistente.'); });
  data.ideas.forEach((row, i) => { if (!pains.has(row.pain)) issue(['ideas', i, 'pain'], 'Dolor inexistente.'); });
  data.tests.forEach((row, i) => { if (!ideas.has(row.idea)) issue(['tests', i, 'idea'], 'Idea inexistente.'); });
});

export type StrategySeed = z.infer<typeof strategySeed>;
export const pesqueraSeed = () => strategySeed.parse(rawSeed);
