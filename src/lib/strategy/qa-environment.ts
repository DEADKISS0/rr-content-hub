import { QA_PRIMARY_BRAND } from './qa-brands';
const QA_REF = 'vltugwbigbgslujiorso';
const QA_SLUG = QA_PRIMARY_BRAND;
const QA_HOST = `https://${QA_REF}.supabase.co`;
type Env = Record<string,string|undefined>;

/** Only the isolated Five strategy review; never switches a production process. */
export function strategyQaRequested(env:Env=process.env) {
  return env.VERCEL_ENV==='preview' && env.HUB_FIVE_STRATEGY_QA==='1';
}
export function strategyQaEnvironment(env:Env=process.env) {
  if(!strategyQaRequested(env)||env.HUB_FIVE_STRATEGY_QA_URL!==QA_HOST)return null;
  const anonKey=env.HUB_FIVE_STRATEGY_QA_ANON_KEY;
  const serviceKey=env.HUB_FIVE_STRATEGY_QA_SERVICE_KEY;
  const secret=env.HUB_FIVE_STRATEGY_QA_SESSION_SECRET;
  if(!anonKey||!serviceKey||!secret)return null;
  return {url:QA_HOST,anonKey,serviceKey,secret,slug:QA_SLUG};
}
