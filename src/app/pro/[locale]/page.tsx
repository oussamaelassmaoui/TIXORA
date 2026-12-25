import {notFound} from 'next/navigation';
import AdminGate from '@/components/admin/gate';
import {PwaInstall} from '@/components/pwa';

export default async function ProPage({params}:{params:Promise<{locale:string}>}){
  const {locale}=await params;
  if(locale!=='fr'&&locale!=='ar')notFound();
  return <><div className="pro-install-shell"><PwaInstall locale={locale} pro/></div><AdminGate locale={locale} pro/></>;
}
