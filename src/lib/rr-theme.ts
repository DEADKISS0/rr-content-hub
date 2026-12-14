export const RR_THEME_KEY = 'rr-content-hub-tema';
export const RR_THEME_QUERY = '(prefers-color-scheme: dark)';
export type TemaRR = 'system' | 'light' | 'dark';

// 2026-12-14, Santiago: «el sistema en modo oscuro predeterminado, ya si la
// gente lo quiere cambiar a claro». Sin elección guardada, oscuro.
export function normalizarTema(value: unknown): TemaRR {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'dark';
}

export function resolverTema(tema: TemaRR, sistemaOscuro: boolean): 'light' | 'dark' {
  return tema === 'system' ? (sistemaOscuro ? 'dark' : 'light') : tema;
}

// Se ejecuta antes de pintar. Valores cerrados, nunca HTML o instrucciones procedentes del almacenamiento.
export const RR_THEME_BOOTSTRAP = `(function(){
var k=${JSON.stringify(RR_THEME_KEY)},q=${JSON.stringify(RR_THEME_QUERY)},p='dark';
try{var x=localStorage.getItem(k);if(x==='light'||x==='dark'||x==='system')p=x;}catch(_){}
var root=document.documentElement;root.dataset.rrThemePreference=p;
root.dataset.rrTheme=p==='system'?(matchMedia(q).matches?'dark':'light'):p;
if(typeof location!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname)
&&typeof navigator!=='undefined'&&navigator.serviceWorker&&navigator.serviceWorker.controller
&&navigator.serviceWorker.controller.scriptURL===location.origin+'/sw.js'){
try{
  var marker='rr-preview-sin-cache-v2';
  if(!sessionStorage.getItem(marker)){
    sessionStorage.setItem(marker,'1');
    navigator.serviceWorker.getRegistration('/').then(function(registro){
      if(!registro)return;
      return registro.unregister().then(function(){
        if(typeof caches==='undefined')return;
        return caches.keys().then(function(keys){return Promise.all(keys.filter(function(n){return n.startsWith('rr-hub-');}).map(function(n){return caches.delete(n);}));});
      }).then(function(){location.reload();});
    }).catch(function(){});
  }
}catch(_){}
}
})();`;
