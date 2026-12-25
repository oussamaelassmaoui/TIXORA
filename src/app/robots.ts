import type {MetadataRoute} from 'next';
import {siteOrigin,indexable} from '@/lib/event-seo';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots{
 const origin=siteOrigin();
 return {rules:{userAgent:'*',allow:'/',disallow:['/api/admin/','/api/customer/','/api/orders/']},...(indexable(origin)?{sitemap:origin+'/sitemap.xml'}:{})};
}
