import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import AdminGate from '@/components/admin/gate';
import './admin.css';

export const metadata: Metadata = { title: 'Administration · TIXORA', robots: {index:false,follow:false} };
export default async function AdminPage({ params }: { params: Promise<{locale:string}> }) {
  const {locale} = await params;
  if (locale !== 'fr' && locale !== 'ar') notFound();
  return <AdminGate locale={locale}/>;
}
