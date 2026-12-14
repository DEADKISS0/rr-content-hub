import Image from 'next/image';

export function RRBrand({ size = 'normal' }: { size?: 'normal' | 'small' }) {
  return <span className={`rr-brand-mark rr-brand-mark--${size}`}>
    <Image src="/brand/rr-symbol-fucsia-on-negro.png" alt="RR Aliados" width={67} height={51} />
  </span>;
}
