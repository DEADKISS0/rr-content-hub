import { afterEach, describe, expect, it, vi } from 'vitest';
import { QA_PROFILES, readStrategyQaSession, signStrategyQaSession } from './qa-session';

function enable() {
  vi.stubEnv('VERCEL_ENV','preview');
  vi.stubEnv('HUB_FIVE_STRATEGY_QA','1');
  vi.stubEnv('HUB_FIVE_STRATEGY_QA_URL','https://vltugwbigbgslujiorso.supabase.co');
  vi.stubEnv('HUB_FIVE_STRATEGY_QA_ANON_KEY','fixture');
  vi.stubEnv('HUB_FIVE_STRATEGY_QA_SERVICE_KEY','fixture');
  vi.stubEnv('HUB_FIVE_STRATEGY_QA_SESSION_SECRET','long-local-synthetic-test-session-secret');
}
const slug='pesquera-estrategia-qa';
const req=(token:string,site='same-origin')=>new Request('https://example.invalid/api/strategy-tree/'+slug,{headers:{'x-five-strategy-qa':token,'sec-fetch-site':site}});
afterEach(()=>{vi.unstubAllEnvs();vi.useRealTimers();});

describe('inicio de revisión sin cookies',()=>{
  it('acepta la sesión de prueba solo en su marca, incluso sin cookies',()=>{
    enable();
    const token=signStrategyQaSession('cliente','Cliente QA')!;
    expect(readStrategyQaSession(req(token),slug)?.email).toBe(QA_PROFILES.cliente);
    expect(readStrategyQaSession(req(token),'otra-marca')).toBeNull();
    expect(readStrategyQaSession(req(token,'cross-site'),slug)).toBeNull();
    expect(readStrategyQaSession(req('inválido'),slug)).toBeNull();
  });
  it('lets the RR test profile enter another fixture, but not reuse a token across brands',()=>{
    enable();
    const other='c2ls-navegacion-qa';
    const token=signStrategyQaSession('rr','RR QA',other)!;
    expect(readStrategyQaSession(req(token),other)?.email).toBe(QA_PROFILES.rr);
    expect(readStrategyQaSession(req(token),slug)).toBeNull();
    expect(signStrategyQaSession('cliente','Cliente QA',other)).toBeNull();
    expect(signStrategyQaSession('rr','RR QA','c2ls')).toBeNull();
  });
  it('no usa el perfil de prueba fuera de Preview y la sesión expira',()=>{
    enable();vi.useFakeTimers();
    const token=signStrategyQaSession('rr','RR QA')!;
    vi.setSystemTime(Date.now()+2*60*60*1000+10);
    expect(readStrategyQaSession(req(token),slug)).toBeNull();
    vi.stubEnv('VERCEL_ENV','production');
    expect(signStrategyQaSession('rr','RR QA')).toBeNull();
    expect(readStrategyQaSession(req(token),slug)).toBeNull();
  });
});
