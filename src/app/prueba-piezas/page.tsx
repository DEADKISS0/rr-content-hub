import { notFound } from 'next/navigation';
import { PiezasDePrueba } from '@/components/piezas-de-prueba';

export default function BoardPreviewPage() {
  if (process.env.VERCEL_ENV !== 'preview' && process.env.NODE_ENV !== 'development') notFound();
  return <PiezasDePrueba />;
}
