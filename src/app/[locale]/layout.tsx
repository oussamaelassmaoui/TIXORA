import type { Metadata, Viewport } from 'next';
import { notFound } from 'next/navigation';
import '../globals.css';
import '../pwa.css';
import {PwaProvider} from '@/components/pwa';
export const viewport:Viewport={themeColor:'#10121b'};
export const metadata: Metadata = {
  title: 'TIXORA — Billetterie officielle',
  description: 'Découvrez les événements TIXORA / اكتشف فعاليات تيكسورا',
  icons: {icon: [{url:'/favicon.ico?v=brand29'},{url:'/branding/icon-16.png',sizes:'16x16',type:'image/png'},{url:'/branding/icon-32.png',sizes:'32x32',type:'image/png'},{url:'/branding/icon-48.png',sizes:'48x48',type:'image/png'}],apple:[{url:'/branding/icon-180.png',sizes:'180x180',type:'image/png'}]},
  manifest: '/branding/tixora.webmanifest',
  appleWebApp: {capable:true,title:'TIXORA',statusBarStyle:'black'},
};
export function generateStaticParams() { return [{locale:'fr'}, {locale:'ar'}]; }
export default async function Layout({children,params}: {children:React.ReactNode;params:Promise<{locale:string}>}) {
  const {locale} = await params;
  if (locale !== 'fr' && locale !== 'ar') notFound();
  return <html lang={locale} dir={locale==='ar'?'rtl':'ltr'}><body><PwaProvider locale={locale}>{children}</PwaProvider></body></html>;
}
