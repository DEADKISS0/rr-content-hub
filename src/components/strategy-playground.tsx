import { StrategyCanvas } from '@/components/strategy-canvas';
import { publicStrategyExample } from '@/lib/strategy/public-example';
import type { ReactNode } from 'react';

export function StrategyPlayground({profileControls}:{profileControls?:ReactNode}){
  return <StrategyCanvas projectSlug="ejemplo-local" brandName="Marca de ejemplo"
    showPesqueraTemplate={false} exampleData={publicStrategyExample} profileControls={profileControls}/>;
}
