import type { Metadata } from 'next';
import {notFound} from 'next/navigation';
import CustomerAccount from '@/components/customer-account';
import './account.css';

export const metadata: Metadata={title:'Mes billets · TIXORA',robots:{index:false,follow:false}};

export default async function AccountPage({params}:{params:Promise<{locale:string}>}){
 const {locale}=await params;
 if(locale!=='fr'&&locale!=='ar')notFound();
 return <CustomerAccount locale={locale}/>;
}
