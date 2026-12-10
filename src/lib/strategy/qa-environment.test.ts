import { describe, expect, it } from 'vitest';
import { strategyQaEnvironment, strategyQaRequested } from './qa-environment';
import { workshopEnabled } from '../strategy-workshop';

const qa={VERCEL_ENV:'preview',HUB_FIVE_STRATEGY_QA:'1',HUB_FIVE_STRATEGY_QA_URL:'https://vltugwbigbgslujiorso.supabase.co',
  HUB_FIVE_STRATEGY_QA_ANON_KEY:'fake',HUB_FIVE_STRATEGY_QA_SERVICE_KEY:'fake',HUB_FIVE_STRATEGY_QA_SESSION_SECRET:'fake'};
describe('configuración del preview aislado',()=>{
  it('no se activa en producción ni con un host distinto o credenciales faltantes',()=>{
    expect(strategyQaRequested({...qa,VERCEL_ENV:'production'})).toBe(false);
    expect(strategyQaEnvironment({...qa,VERCEL_ENV:'production'})).toBeNull();
    expect(strategyQaEnvironment({...qa,HUB_FIVE_STRATEGY_QA_URL:'https://other.supabase.co'})).toBeNull();
    expect(strategyQaEnvironment({...qa,HUB_FIVE_STRATEGY_QA_SERVICE_KEY:undefined})).toBeNull();
  });
  it('habilita una sola marca ficticia, no otras',()=>{
    expect(workshopEnabled(qa,'pesquera-estrategia-qa')).toBe(true);
    expect(workshopEnabled(qa,'pesquera')).toBe(false);
  });
});
