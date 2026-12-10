import { describe, expect, it } from 'vitest';
import { strategyDraft, workshopEnabled, workshopPermission } from './strategy-workshop';
const entry = { id:'5ff60669-e09b-463f-bd4f-a86d356c723e', channel:'mayorista', audience:'Restaurantes', pain:'Suministro irregular', idea:'Reel sobre pedidos programados' };
describe('taller compartido por marca', () => {
  it('deja coeditar al equipo y al perfil cliente autorizado, sin ampliar el rol de lectura', () => {
    expect(workshopPermission('client_approver')).toEqual({read:true,write:true,team:false});
    expect(workshopPermission('editor')).toEqual({read:true,write:true,team:true});
    expect(workshopPermission('client_viewer')).toEqual({read:true,write:false,team:false});
    expect(workshopPermission('sin_rol')).toEqual({read:false,write:false,team:false});
  });
  it('acepta guardar por pasos pero no una idea sin su dolor', () => {
    expect(strategyDraft.safeParse({revision:0,entries:[entry]}).success).toBe(true);
    expect(strategyDraft.safeParse({revision:0,entries:[{...entry,pain:'',idea:''}]}).success).toBe(true);
    expect(strategyDraft.safeParse({revision:0,entries:[{...entry,pain:''}]}).success).toBe(false);
  });
  it('no admite métricas, permisos ni identidad dentro del documento compartido', () => {
    expect(strategyDraft.safeParse({revision:0,entries:[{...entry,costoPorLead:30}]}).success).toBe(false);
    expect(strategyDraft.safeParse({revision:0,entries:[entry],email:'otro@example.invalid'}).success).toBe(false);
    expect(strategyDraft.safeParse({revision:0,entries:[entry,entry]}).success).toBe(false);
  });
  it('una vista previa nunca usa una base heredada de producción', () => {
    expect(workshopEnabled({})).toBe(false);
    const env = {HUB_STRATEGY_ENABLED:'1',VERCEL_ENV:'preview',NEXT_PUBLIC_SUPABASE_URL:'https://prod.supabase.co'};
    expect(workshopEnabled(env)).toBe(false);
    expect(workshopEnabled({...env,HUB_BOARD_PREVIEW_DB_REF:'test'})).toBe(false);
    expect(workshopEnabled({...env,HUB_BOARD_PREVIEW_DB_REF:'test',NEXT_PUBLIC_SUPABASE_URL:'https://test.supabase.co'})).toBe(true);
  });
});
