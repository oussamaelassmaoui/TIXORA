import type {MetadataRoute} from 'next';
import {siteOrigin,indexable,sitemapEntries} from '@/lib/event-seo';
import {loadPublicSeoEvents} from '@/lib/public-seo-data';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 const origin=siteOrigin();
 if(!indexable(origin))return [];
 const data=await loadPublicSeoEvents();
 if(!data.ok)throw new Error('Public event catalog temporarily unavailable');
 return sitemapEntries(origin,data.events);
}
