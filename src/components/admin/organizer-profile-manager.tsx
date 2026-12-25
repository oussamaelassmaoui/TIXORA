'use client';
import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react';
import Link from 'next/link';
import {ExternalLink,RefreshCw,Save} from 'lucide-react';
import {api} from '@/lib/api';
import {prepareCover} from '@/lib/prepare-cover';
import {organizerPath,type OrganizerAdmin} from '@/lib/organizers';
import type {Locale} from '@/lib/events';
import {OrganizerAvatar} from '../organizer-identity';

function slugify(value:string){return value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,64).replace(/-$/,'');}
async function logoData(file:File):Promise<string>{
 if(file.size>2000000||!['image/jpeg','image/png'].includes(file.type))throw Error('Logo JPG / PNG : 2 Mo maximum');
 const bitmap=await createImageBitmap(file);try{if(bitmap.width>5000||bitmap.height>5000)throw Error('Image trop grande');}finally{bitmap.close();}
 return await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>{const data=String(r.result).split(',')[1];if(!data)reject(Error('Image invalide'));else resolve(data);};r.onerror=()=>reject(Error('Image indisponible'));r.readAsDataURL(file);});
}
export default function OrganizerProfileManager({locale,admin}:{locale:Locale;admin:boolean}){
 const ar=locale==='ar',tr=(fr:string,a:string)=>ar?a:fr;
 const [rows,setRows]=useState<OrganizerAdmin[]|null>(null),[selected,setSelected]=useState(0),[loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0);
 const lock=useRef(false);
 const load=useCallback(async()=>{
  setLoading(true);setError('');try{const values=await api<OrganizerAdmin[]>('admin/organizer-profiles');if(!Array.isArray(values))throw Error('Invalid response');
   setRows(values);setSelected(old=>values.some(v=>v.id===old)?old:values[0]?.id??0);
  }catch{setError(locale==='ar'?'تعذر تحميل ملفات المنظمين.':'Impossible de charger les profils.');}finally{setLoading(false);}
 },[locale]);
 useEffect(()=>{
  const timer=window.setTimeout(()=>{void load();},0);
  return()=>window.clearTimeout(timer);
 },[load]);
 const entry=rows?.find(r=>r.id===selected),p=entry?.profile;
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!entry||lock.current)return;lock.current=true;setSaving(true);setError('');setNotice('');
  const f=new FormData(e.currentTarget),v=(key:string)=>String(f.get(key)??'').trim();
  try{
   const logo=f.get('logo'),cover=f.get('cover'),logoUpload=logo instanceof File&&logo.size?await logoData(logo):undefined,coverUpload=cover instanceof File&&cover.size?await prepareCover(cover):undefined;
   const result=await api<OrganizerAdmin>('admin/organizer-profiles/'+entry.id,'PUT',{
    name:v('name'),slug:p?.slug??v('slug'),description:v('description'),city:v('city'),country:v('country'),
    website:v('website'),instagram:v('instagram'),facebook:v('facebook'),tiktok:v('tiktok'),contactEmail:v('contactEmail'),phone:v('phone'),
    published:f.get('published')==='on',removeLogo:f.get('removeLogo')==='on',removeCover:f.get('removeCover')==='on',logoUpload,coverUpload,
    ...(admin?{verified:f.get('verified')==='on',adminHidden:f.get('adminHidden')==='on'}:{})
   });
   setRows(old=>old?.map(r=>r.id===result.id?result:r)??[result]);setRevision(n=>n+1);setNotice(tr('Profil enregistré.','تم حفظ الملف.'));
  }catch(e){setError((e as Error).message);}finally{setSaving(false);lock.current=false;}
 }
 const visible=Boolean(p?.published&&!p.adminHidden&&entry?.active);
 return <section className="a-panel org-editor"><div className="a-panel-head"><div><h2>{admin?tr('Profils des organisateurs','ملفات المنظمين'):tr('Mon profil public','ملفي العام')}</h2><p>{tr('Choisissez les informations visibles par les visiteurs.','اختر المعلومات التي تظهر للزوار.')}</p></div><button className="a-secondary" type="button" onClick={()=>void load()} disabled={loading||saving}><RefreshCw size={16}/>{tr('Actualiser','تحديث')}</button></div>
 {admin&&rows&&rows.length>0&&<label className="org-field">{tr('Collaborateur','المنظم')}<select value={selected} disabled={saving||loading} onChange={e=>{setSelected(Number(e.target.value));setError('');setNotice('');}}>{rows.map(r=><option key={r.id} value={r.id}>{r.accountName}{r.active?'':tr(' — Désactivé',' — معطل')}</option>)}</select></label>}
 {error&&<p role="alert" className="a-form-error">{error}</p>}{notice&&<p role="status" className="a-notice">{notice}</p>}
 {loading&&!rows?<p>{tr('Chargement…','جاري التحميل…')}</p>:!entry?<p>{tr('Aucun collaborateur disponible.','لا يوجد منظم متاح.')}</p>:<form key={entry.id+'-'+revision} onSubmit={save} className="org-editor-form">
  <div className="org-editor-preview" style={p?.cover?{backgroundImage:'linear-gradient(0deg,#14121fdd,#14121f44),url("'+p.cover+'")'}:undefined}><OrganizerAvatar profile={{name:p?.name??entry.accountName,logo:p?.logo??null}}/><div><strong>{p?.name??entry.accountName}</strong><small>{visible?tr('Publié','منشور'):tr('Non visible publiquement','غير ظاهر للعموم')}</small></div>{visible&&p&&<Link target="_blank" rel="noopener" href={organizerPath(locale,p.slug)} className="a-secondary"><ExternalLink size={16}/>{tr('Voir le profil','عرض الملف')}</Link>}</div>
  <div className="org-editor-grid">
   <label className="org-field">{tr('Nom commercial','الاسم التجاري')}<input required name="name" maxLength={100} defaultValue={p?.name??entry.accountName}/></label>
   <label className="org-field">{tr('Lien public permanent','الرابط العام الدائم')}<input name="slug" required readOnly={Boolean(p)} dir="ltr" pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={64} defaultValue={p?.slug??slugify(entry.accountName)}/><small>{tr('Lettres a-z, chiffres et tirets. Non modifiable après le premier enregistrement.','حروف لاتينية وأرقام وشرطات. لا يتغير بعد الحفظ الأول.')}</small></label>
   <label className="org-field">{tr('Ville','المدينة')}<input name="city" maxLength={100} defaultValue={p?.city}/></label>
   <label className="org-field">{tr('Pays','البلد')}<input name="country" maxLength={100} defaultValue={p?.country}/></label>
   <label className="org-field org-wide">{tr('Description','الوصف')}<textarea name="description" rows={4} maxLength={3000} defaultValue={p?.description}/></label>
   <label className="org-field">{tr('Logo JPG / PNG (2 Mo)','الشعار (2 ميغابايت)')}<input name="logo" type="file" accept="image/jpeg,image/png"/></label>
   <label className="org-field">{tr('Couverture JPG / PNG (2 Mo)','الغلاف (2 ميغابايت)')}<input name="cover" type="file" accept="image/jpeg,image/png"/></label>
   {p?.logo&&<label className="org-check"><input name="removeLogo" type="checkbox"/>{tr('Retirer le logo','إزالة الشعار')}</label>}
   {p?.cover&&<label className="org-check"><input name="removeCover" type="checkbox"/>{tr('Retirer la couverture','إزالة الغلاف')}</label>}
   {(['website','instagram','facebook','tiktok'] as const).map(key=><label className="org-field" key={key}>{key==='website'?tr('Site web','الموقع'):key}<input type="url" name={key} dir="ltr" placeholder="https://" maxLength={255} defaultValue={p?.[key]}/></label>)}
   <label className="org-field">{tr('E-mail public (facultatif)','بريد عام (اختياري)')}<input type="email" name="contactEmail" dir="ltr" maxLength={255} defaultValue={p?.contactEmail}/></label>
   <label className="org-field">{tr('Téléphone public (facultatif)','هاتف عام (اختياري)')}<input type="tel" name="phone" dir="ltr" maxLength={40} defaultValue={p?.phone}/></label>
  </div>
  <p className="org-editor-note">{tr('Seules les informations saisies ici deviennent publiques. Ne publiez pas de coordonnées privées.','المعلومات المدخلة هنا فقط تصبح عامة. لا تنشر بيانات خاصة.')}</p>
  <label className="org-check"><input type="checkbox" name="published" defaultChecked={p?.published??false}/>{tr('Publier mon profil','نشر الملف العام')}</label>
  {p?.adminHidden&&!admin&&<p className="org-editor-note">{tr('Profil masqué par l’administration.','تم إخفاء الملف من قبل الإدارة.')}</p>}
  {admin&&<><label className="org-check"><input type="checkbox" name="verified" defaultChecked={p?.verified??false}/>{tr('Attribuer le badge « Vérifié »','منح شارة التوثيق')}</label><label className="org-check"><input type="checkbox" name="adminHidden" defaultChecked={p?.adminHidden??false}/>{tr('Masquer par décision administrative','إخفاء بقرار إداري')}</label></>}
  <button className="a-primary" type="submit" disabled={saving||loading}><Save size={18}/>{saving?tr('Enregistrement…','جاري الحفظ…'):tr('Enregistrer','حفظ')}</button>
 </form>}
 </section>;
}
