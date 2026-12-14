import type { MapData } from './canvas';

// Complete and deliberately fictional. Never populate from project records or Supabase.
const segment='826ba0d8-6102-43bd-9a2f-93668d822b31';
const pain='a6b0e138-effe-4cae-8a92-02dac5e4d219';
const idea='7b9701c5-0bda-4d56-944f-0f88e02529f0';
const test='eec302ee-fa59-4cc7-b126-a0af89326538';
export const publicStrategyExample:MapData={
  segments:[{id:segment,name:'Cliente que compra por volumen',channel:'mayorista',purchase_frequency:'Ejemplo: compra recurrente'}],
  pains:[{id:pain,segment_id:segment,title:'No sabe cuánto pedir',intensity:'media',purchase_stage:'consideracion'}],
  ideas:[{id:idea,pain_id:pain,title:'Guía para calcular un pedido',hook:'Tres preguntas antes de comprar',format:'Carrusel',channel:'Instagram',state:'idea'}],
  tests:[{id:test,idea_id:idea,hypothesis:'Ejemplo de prueba: comparar dos ganchos',platform:'Instagram',tested_on:'',learning:'Sin resultados; es un ejemplo.',next_action:'Comparar la misma idea con dos versiones.'}],
  canvas:{brand:{name:'Marca de ejemplo'},layout:{mayorista:{expanded:true},[segment]:{expanded:true},[pain]:{expanded:true},[idea]:{expanded:true}}},
};
