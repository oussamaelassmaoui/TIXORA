import type {Metadata} from 'next';
import {publicMetadata,siteOrigin} from '@/lib/event-seo';
import { notFound } from 'next/navigation';
import Home from '@/components/home';
export async function generateMetadata({params}: {params:Promise<{locale:string}>}):Promise<Metadata>{
 const {locale}=await params;
 if(locale!=='fr'&&locale!=='ar')notFound();
 return publicMetadata(locale,siteOrigin());
}
export default async function Page({params}: {params:Promise<{locale:string}>}) {
  const {locale} = await params;
  if (locale !== 'fr' && locale !== 'ar') notFound();
  return <Home locale={locale}/>;
}
