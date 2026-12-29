import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import PrivateRsvp from '@/components/private-rsvp';
export const metadata:Metadata={title:'Invitation privée · TIXORA',robots:{index:false,follow:false},referrer:'no-referrer'};
export default async function Page({params}:{params:Promise<{locale:string}>}){const {locale}=await params;if(locale!=='fr'&&locale!=='ar')notFound();return <PrivateRsvp locale={locale}/>;}
