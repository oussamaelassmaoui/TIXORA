'use client';
import {useRef,useState,type FormEvent} from 'react';
import {Music2,Mic2,BriefcaseBusiness,Palette,Ticket,CalendarDays,BookOpen,Image as ImageIcon,Pencil,Plus,Archive,RotateCcw,X} from 'lucide-react';
import type {EventCategory,Locale,CategoryIcon,CategoryColor} from '@/lib/events';
import type {AdminEvent} from '@/lib/admin';
import type {Mutate} from './gate';

const icons={music:Music2,festival:Mic2,business:BriefcaseBusiness,art:Palette,sport:Ticket,workshop:BookOpen,exhibition:ImageIcon,other:CalendarDays};
const choices:Record<CategoryIcon,{fr:string;ar:string}>={music:{fr:'Musique',ar:'موسيقى'},festival:{fr:'Festival',ar:'مهرجان'},business:{fr:'Conférence',ar:'مؤتمر'},art:{fr:'Arts',ar:'فنون'},sport:{fr:'Sport',ar:'رياضة'},workshop:{fr:'Atelier',ar:'ورشة'},exhibition:{fr:'Exposition',ar:'معرض'},other:{fr:'Calendrier',ar:'تقويم'}};
const colors:Record<CategoryColor,{fr:string;ar:string}>={purple:{fr:'Violet',ar:'بنفسجي'},orange:{fr:'Orange',ar:'برتقالي'},blue:{fr:'Bleu',ar:'أزرق'},pink:{fr:'Rose',ar:'وردي'}};

export default function EventCategoryManager({locale,catalog,events,mutate,busy}:{locale:Locale;catalog:EventCategory[];events:AdminEvent[];mutate:Mutate;busy:boolean}){
 const ar=locale==='ar',l=(fr:string,a:string)=>ar?a:fr;
 const [editing,setEditing]=useState<EventCategory|null>(null);
 const [show,setShow]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[working,setWorking]=useState(false);
 const [query,setQuery]=useState('');
 const lock=useRef(false);
 const ordered=[...catalog].sort((a,b)=>a.position-b.position||a.id.localeCompare(b.id));
 const rows=ordered.filter(c=>[c.fr,c.ar].some(n=>n.toLowerCase().includes(query.trim().toLowerCase())));
 function open(category:EventCategory|null){setEditing(category);setShow(true);setError('');setNotice('');}
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(lock.current)return;
  const form=new FormData(e.currentTarget);
  lock.current=true;setWorking(true);setError('');setNotice('');
  try{
    await mutate(editing?'admin/event-categories/'+editing.id:'admin/event-categories',editing?'PUT':'POST',{source_locale:form.get('sourceLocale'),fr:String(form.get('fr')??'').trim(),ar:String(form.get('ar')??'').trim(),icon:form.get('icon'),color:form.get('color'),position:Number(form.get('position'))});
    setShow(false);setEditing(null);setNotice(l('Catégorie enregistrée.','تم حفظ التصنيف.'));
  }catch(e){setError((e as Error).message);}finally{lock.current=false;setWorking(false);}
 }
 async function toggle(c:EventCategory){
  if(lock.current||c.active&&!window.confirm(l('Archiver cette catégorie ? Les événements existants restent accessibles.','أرشفة التصنيف؟ تبقى الفعاليات الحالية متاحة.')))return;
  lock.current=true;setWorking(true);setError('');setNotice('');
  try{await mutate('admin/event-categories/'+c.id+'/status','PATCH',{active:!c.active});setNotice(c.active?l('Catégorie archivée.','تمت الأرشفة.'):l('Catégorie réactivée.','تمت إعادة التفعيل.'));}catch(e){setError((e as Error).message);}finally{lock.current=false;setWorking(false);}
 }
 return <div className="promo-admin">
  <section className="a-panel promo-create"><div className="a-panel-head"><div><h2>{l('Catégories des événements','تصنيفات الفعاليات')}</h2><p className="a-muted">{l('Gérez les catégories affichées sur le site. Les tarifs Standard et VIP restent indépendants.','إدارة التصنيفات الظاهرة في الموقع. أسعار التذاكر مستقلة.')}</p></div><button className="a-primary" onClick={()=>open(null)} disabled={busy||working}><Plus size={18}/>{l('Nouvelle catégorie','تصنيف جديد')}</button></div>
   {show&&<form key={editing?.id??'new'} className="event-category-form" onSubmit={save}>
    <div className="a-panel-head"><h3>{editing?l('Modifier la catégorie','تعديل التصنيف'):l('Ajouter une catégorie','إضافة تصنيف')}</h3><button type="button" className="a-icon-button" aria-label={l('Fermer','إغلاق')} disabled={working} onClick={()=>{setShow(false);setError('')}}><X size={19}/></button></div>
    <div className="event-category-fields">
      <label>{l("Langue source","اللغة الأصلية")}<select name="sourceLocale" defaultValue={locale}><option value="fr">Français</option><option value="ar">العربية</option></select><small>{l("Laissez la traduction vide si besoin.","اترك الترجمة فارغة عند الحاجة.")}</small></label><label>{l('Nom français','الاسم بالفرنسية')}<input name="fr" maxLength={80} defaultValue={editing?.fr} /></label>
      <label>{l('Nom arabe','الاسم بالعربية')}<input name="ar" maxLength={80} dir="rtl" defaultValue={editing?.ar}/></label>
      <label>{l('Icône','الأيقونة')}<select name="icon" defaultValue={editing?.icon??'other'}>{Object.entries(choices).map(([k,v])=><option key={k} value={k}>{v[locale]}</option>)}</select></label>
      <label>{l('Couleur','اللون')}<select name="color" defaultValue={editing?.color??'purple'}>{Object.entries(colors).map(([k,v])=><option key={k} value={k}>{v[locale]}</option>)}</select></label>
      <label>{l('Ordre d’affichage','ترتيب العرض')}<input required type="number" min="0" max="9999" name="position" defaultValue={editing?.position??Math.min(9999,Math.max(0,...catalog.map(c=>c.position))+1)}/></label>
    </div><button className="a-primary" disabled={busy||working} type="submit">{l('Enregistrer','حفظ')}</button>
   </form>}
   {error&&<p role="alert" className="a-form-error">{error}</p>}{notice&&<p role="status" className="promo-success">{notice}</p>}
  </section>
  <section className="a-panel a-data-panel"><div className="a-toolbar"><label className="a-search"><input placeholder={l('Rechercher une catégorie…','ابحث عن تصنيف…')} value={query} onChange={e=>setQuery(e.target.value)}/></label></div>
   <div className="a-table-scroll"><table className="a-table"><thead><tr>{[l('Catégorie','التصنيف'),l('Nom arabe','الاسم العربي'),l('Événements','الفعاليات'),l('Ordre','الترتيب'),l('Statut','الحالة'),l('Actions','الإجراءات')].map(t=><th key={t}>{t}</th>)}</tr></thead><tbody>
    {rows.map(c=>{const Icon=icons[c.icon]??CalendarDays;return <tr key={c.id}><td><div className="category-name-cell"><span className={'category-icon '+c.color}><Icon size={20}/></span><strong>{c.fr}</strong></div></td><td dir="rtl">{c.ar}</td><td>{events.filter(e=>e.category===c.id).length}</td><td>{c.position}</td><td><span className={'a-status '+(c.active?'published':'archived')}><i/>{c.active?l('Active','نشط'):l('Archivée','مؤرشف')}</span></td><td><div className="a-row-actions"><button className="a-small-action" disabled={busy||working} onClick={()=>open(c)}><Pencil size={15}/>{l('Modifier','تعديل')}</button><button className="a-small-action" disabled={busy||working} onClick={()=>void toggle(c)}>{c.active?<Archive size={15}/>:<RotateCcw size={15}/>} {c.active?l('Archiver','أرشفة'):l('Réactiver','تفعيل')}</button></div></td></tr>})}
    {!rows.length&&<tr><td colSpan={6} className="a-empty">{l('Aucune catégorie.','لا توجد تصنيفات.')}</td></tr>}
   </tbody></table></div></section>
 </div>
}
