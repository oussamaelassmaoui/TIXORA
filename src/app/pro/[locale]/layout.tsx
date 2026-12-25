import type { Metadata, Viewport } from 'next';
import {notFound} from 'next/navigation';
import '../../globals.css';
import '../../pwa.css';
import '../../[locale]/admin/admin.css';
import {PwaProvider} from '@/components/pwa';

export const viewport:Viewport={themeColor:'#17132b'};
export const metadata:Metadata={
  title:'TIXORA PRO — Espace équipe',
  description:'Espace professionnel TIXORA réservé aux membres autorisés.',
  manifest:'/branding/tixora-pro.webmanifest',
  icons:{icon:[{url:'/branding/pro-icon-192.png',sizes:'192x192',type:'image/png'}],apple:[{url:'/branding/pro-icon-180.png',sizes:'180x180',type:'image/png'}]},
  appleWebApp:{capable:true,title:'TIXORA PRO',statusBarStyle:'black'},
  robots:{index:false,follow:false},
};
export function generateStaticParams(){return [{locale:'fr'},{locale:'ar'}];}
export default async function ProLayout({children,params}:{children:React.ReactNode;params:Promise<{locale:string}>}){
  const {locale}=await params;
  if(locale!=='fr'&&locale!=='ar')notFound();
  return <html lang={locale} dir={locale==='ar'?'rtl':'ltr'}><body><PwaProvider locale={locale} pro>{children}</PwaProvider></body></html>;
}
