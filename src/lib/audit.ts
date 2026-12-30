import type {Locale} from './events';

export type AuditEntry={id:number;action:string;target_id:string|null;status:number;created_at:string;actor:string|null};

const actions:Record<string,Record<Locale,string>>={
 'login.success':{fr:'Connexion',ar:'تسجيل الدخول'},
 'login.failed':{fr:'Tentative de connexion',ar:'محاولة تسجيل الدخول'},
 'login.otp_failed':{fr:'Échec de la double authentification (ancien système)',ar:'فشل المصادقة الثنائية (النظام السابق)'},
 'logout':{fr:'Déconnexion',ar:'تسجيل الخروج'},
 'POST api/admin/events':{fr:'Création d’un événement',ar:'إنشاء فعالية'},
 'PUT api/admin/events/{id}':{fr:'Modification d’un événement',ar:'تعديل فعالية'},
 'POST api/admin/events/{id}/multipart':{fr:'Modification d’un événement',ar:'تعديل فعالية'},
 'PATCH api/admin/events/{id}/status':{fr:'Changement du statut d’un événement',ar:'تغيير حالة فعالية'},
 'POST api/admin/orders/{id}/cash':{fr:'Confirmation du paiement en espèces',ar:'تأكيد الأداء نقداً'},
 'POST api/admin/orders/{id}/cancel':{fr:'Annulation d’une commande',ar:'إلغاء طلب'},
 'POST api/admin/orders/{id}/ticket-email':{fr:'Envoi des billets par e-mail (demande)',ar:'طلب إرسال التذاكر بالبريد'},
 'POST api/admin/orders/{id}/refund':{fr:'Demande de remboursement',ar:'طلب استرجاع المبلغ'},
 'POST api/admin/refunds/{id}/confirm':{fr:'Confirmation du remboursement',ar:'تأكيد استرجاع المبلغ'},
 'POST api/admin/promos':{fr:'Création d’un code promo',ar:'إنشاء رمز تخفيض'},
 'PATCH api/admin/promos/{id}':{fr:'Changement du statut d’un code promo',ar:'تغيير حالة رمز تخفيض'},
 'POST api/admin/staff':{fr:'Ajout d’un membre de l’équipe',ar:'إضافة عضو للفريق'},
 'PATCH api/admin/staff/{id}':{fr:'Changement du statut d’un membre',ar:'تغيير حالة عضو الفريق'},
 'POST api/admin/staff/{id}/password':{fr:'Modification du mot de passe d’un membre',ar:'تغيير كلمة مرور عضو'},
 'POST api/admin/event-categories':{fr:'Création d’une catégorie',ar:'إنشاء تصنيف'},
 'PUT api/admin/event-categories/{id}':{fr:'Modification d’une catégorie',ar:'تعديل تصنيف'},
 'PATCH api/admin/event-categories/{id}/status':{fr:'Changement du statut d’une catégorie',ar:'تغيير حالة تصنيف'},
 'PATCH api/admin/finance/{id}/rate':{fr:'Modification du taux de commission',ar:'تعديل نسبة العمولة'},
 'POST api/admin/finance/{id}/settlements':{fr:'Enregistrement d’un règlement',ar:'تسجيل تسوية'},
 'POST api/admin/finance/{id}/settlements/{settlementId}/void':{fr:'Correction d’une écriture financière',ar:'تصحيح قيد مالي'},
 'PUT api/admin/organizer-profiles/{id}':{fr:'Modification du profil public organisateur',ar:'تعديل الملف العام للمنظم'},
 'POST api/admin/organizer-profiles/{id}/multipart':{fr:'Modification du profil public organisateur',ar:'تعديل الملف العام للمنظم'},
 'PUT api/admin/events/{id}/seating':{fr:'Configuration du plan de salle',ar:'إعداد مخطط القاعة'},
 'PATCH api/admin/events/{id}/seating/block':{fr:'Blocage / libération de siège',ar:'حظر أو تحرير مقعد'},
 'POST api/admin/offline-scan/prepare':{fr:'Activation du poste hors connexion',ar:'تفعيل جهاز دون اتصال'},
 'POST api/admin/offline-scan/{id}/sync':{fr:'Synchronisation du poste hors connexion',ar:'مزامنة جهاز دون اتصال'},
 'POST api/admin/offline-scan/{id}/sync conflicts':{fr:'Synchronisation du poste hors connexion',ar:'مزامنة جهاز دون اتصال'},
 'POST api/admin/offline-scan/{id}/close':{fr:'Clôture du poste hors connexion',ar:'إنهاء جهاز دون اتصال'},
 'POST api/admin/check-in':{fr:'Contrôle d’un billet',ar:'التحقق من تذكرة'},
 'POST api/admin/check-in valid':{fr:'Contrôle d’un billet',ar:'التحقق من تذكرة'},
 'POST api/admin/check-in used':{fr:'Contrôle d’un billet',ar:'التحقق من تذكرة'},
 'POST api/admin/check-in invalid':{fr:'Contrôle d’un billet',ar:'التحقق من تذكرة'},
};

export function auditAction(action:string,locale:Locale):string {
 return Object.hasOwn(actions,action)?actions[action][locale]:(locale==='ar'?'عملية أخرى':'Autre opération');
}
export type AuditOutcome='success'|'warning'|'error'|'unknown';
export function auditOutcome(entry:Pick<AuditEntry,'action'|'status'>,locale:Locale):{kind:AuditOutcome;label:string} {
 const l=(fr:string,ar:string)=>locale==='ar'?ar:fr;
 if(entry.status===401||entry.status===403)return {kind:'error',label:l('Refusé','مرفوض')};
 if(entry.status>=400)return {kind:'error',label:l('Échec','فشل')};
 if(entry.status>=200&&entry.status<300){
  if(entry.action==='POST api/admin/offline-scan/{id}/sync conflicts')return {kind:'warning',label:l('Conflits à vérifier','تعارضات للمراجعة')};
  if(entry.action==='POST api/admin/check-in used')return {kind:'warning',label:l('Déjà utilisé','مستعملة سابقاً')};
  if(entry.action==='POST api/admin/check-in invalid')return {kind:'error',label:l('Billet refusé','تذكرة مرفوضة')};
  if(entry.action==='POST api/admin/check-in')return {kind:'unknown',label:l('Résultat non enregistré','النتيجة غير مسجلة')};
  if(entry.action==='POST api/admin/check-in valid')return {kind:'success',label:l('Billet accepté','تذكرة مقبولة')};
  return {kind:'success',label:l('Réussi','ناجح')};
 }
 return {kind:'unknown',label:l('À vérifier','يحتاج للتحقق')};
}
