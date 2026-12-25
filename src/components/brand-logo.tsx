import Image from 'next/image';

/** The supplied transparent TIXORA wordmarks; use the full lockup only where there is room. */
export default function BrandLogo({full=false}:{full?:boolean}) {
  return <span className={'tixora-brand-logo'+(full?' tixora-brand-full':'')}>
    <Image src={full?'/branding/logo-full-dark.webp':'/branding/logo-navbar-dark.webp'} alt="TIXORA" fill unoptimized sizes="230px" />
  </span>;
}
