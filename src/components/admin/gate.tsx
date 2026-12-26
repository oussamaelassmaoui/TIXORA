'use client';
import {useEffect,useState,type FormEvent} from 'react';
import Link from 'next/link';
import BrandLogo from '@/components/brand-logo';
import {LockKeyhole,LogIn,RefreshCw} from 'lucide-react';
import {api,ApiError} from '@/lib/api';
import type {AdminData,StaffUser,CheckIn} from '@/lib/admin';
import type {Locale} from '@/lib/events';
import AdminDashboard from './dashboard';
import ScannerWorkspace from './scanner-workspace';

export type Mutate=(path:string,method:string,body?:unknown,onProgress?:(percent:number)=>void)=>Promise<unknown>;
export default function AdminGate({locale,pro=false}:{locale:Locale;pro?:boolean}){
 const ar=locale==='ar';
 const [data,setData]=useState<AdminData|null>(null);
 const [user,setUser]=useState<StaffUser|null>(null);
 const [history,setHistory]=useState<CheckIn[]>([]);
 const [state,setState]=useState<'loading'|'login'|'error'>('loading');
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function load(){
  try{
   const me=await api<StaffUser>('admin/me');
   if(me.role==='scanner'){setHistory(await api<CheckIn[]>('admin/check-ins'));setData(null);}
   else{setData(await api<AdminData>('admin/data'));setHistory([]);}
   setUser(me);setError('');
  }
  catch(e){setUser(null);setData(null);setState(e instanceof ApiError&&[401,403].includes(e.status)?'login':'error');setError((e as Error).message);}
 }
 useEffect(()=>{let active=true;
  async function initial(){try{const me=await api<StaffUser>('admin/me');const value=me.role==='scanner'?await api<CheckIn[]>('admin/check-ins'):await api<AdminData>('admin/data');if(!active)return;if(me.role==='scanner')setHistory(value as CheckIn[]);else setData(value as AdminData);setUser(me);}catch(e){if(active){setState(e instanceof ApiError&&[401,403].includes(e.status)?'login':'error');setError(e instanceof ApiError&&e.status===401?'':(e as Error).message);}}}
  void initial();return()=>{active=false;};
 },[]);
 async function login(e:FormEvent<HTMLFormElement>){
  e.preventDefault();setBusy(true);setError('');
  const f=new FormData(e.currentTarget);
  try{await api('login','POST',{email:f.get('email'),password:f.get('password')});await load();}
  catch(e){setError((e as Error).message);}finally{setBusy(false);}
 }
 async function mutate(path:string,method:string,body?:unknown,onProgress?:(percent:number)=>void){
  if(busy)throw new Error(ar?'انتظر انتهاء العملية':'Une opération est déjà en cours.');
  setBusy(true);
  try{const result=await api(path,method,body,onProgress);await load();return result;}
  catch(e){if(e instanceof ApiError&&[401,403].includes(e.status)){setUser(null);setData(null);setState('login');}throw e;}
  finally{setBusy(false);}
 }
 async function logout(){
  try{await api('logout','POST');setUser(null);setData(null);setHistory([]);setState('login');setError('');}
  catch(e){setError((e as Error).message);}
 }
 if(user?.role==='scanner')return <ScannerWorkspace pro={pro} locale={locale} user={user} history={history} mutate={mutate} logout={logout} refresh={load} busy={busy}/>;
 if(data&&user)return <AdminDashboard pro={pro} key={user.id} user={user} locale={locale} data={data} mutate={mutate} logout={logout} refresh={load} busy={busy}/>;
 return <div className="admin-app a-auth"><div className="a-panel a-auth-card"><Link href={pro?'/pro/'+locale:'/'+locale} className="a-brand"><BrandLogo full/></Link>{pro&&<span className="pro-wordmark">PRO</span>}
 <span className="a-scan-icon"><LockKeyhole size={40}/></span><h1>{ar?'دخول الإدارة':'Connexion équipe'}</h1>
 <p>{ar?'سجل الدخول باستخدام حساب تيكسورا.':'Connectez-vous avec votre compte Tixora.'}</p>
 {state==='loading'?<p role="status">{ar?'جاري التحميل…':'Chargement…'}</p>:state==='error'?<button className="a-secondary" onClick={()=>void load()}><RefreshCw size={16}/>{ar?'إعادة المحاولة':'Réessayer'}</button>:<form onSubmit={login} className="a-auth-form"><label>{ar?'البريد الإلكتروني':'E-mail'}<input type="email" name="email" autoComplete="username" required/></label><label>{ar?'كلمة المرور':'Mot de passe'}<input type="password" name="password" autoComplete="current-password" required/></label><button className="a-primary" type="submit" disabled={busy}><LogIn size={18}/>{ar?'دخول':'Se connecter'}</button></form>}
 {error&&<p className="a-form-error" role="alert">{error}</p>}{!pro&&<Link href={'/pro/'+locale} className="a-secondary">{ar?'تطبيق TIXORA PRO':'Installer TIXORA PRO'}</Link>}{pro&&<Link href={ar?'/pro/fr':'/pro/ar'} className="a-text-button">{ar?'Français':'العربية'}</Link>}<Link href={'/'+locale} className="a-text-button">{ar?'العودة للموقع':'Retour au site'}</Link></div></div>;
}
