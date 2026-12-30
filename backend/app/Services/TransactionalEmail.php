<?php
namespace App\Services;

use Illuminate\Support\Facades\Mail;

/** Fixed templates; all dynamic content is escaped, and links use the configured public origin. */
final class TransactionalEmail {
 public static function locale(?string $value): string {return $value==='ar'?'ar':'fr';}
 public static function origin(): string {
  $url=(string)(config('eventora.website')?:'https://tixora.osm.serv00.net');
  $p=parse_url($url);
  if(!is_array($p)||($p['scheme']??'')!=='https'||!isset($p['host'])||!preg_match('/^[a-z0-9.-]+$/iD',$p['host'])||isset($p['user'],$p['pass'])||isset($p['user'])||isset($p['pass'])||isset($p['query'])||isset($p['fragment'])||!in_array($p['path']??'',['','/'],true)||isset($p['port']))return 'https://tixora.osm.serv00.net';
  return 'https://'.$p['host'];
 }
 public static function localized(mixed $value,string $locale): string {
  $v=is_string($value)?json_decode($value,true):$value;
  return is_array($v)?(string)(($v[$locale]??'')?:($v['fr']??$v['ar']??'')):(is_string($value)?$value:'');
 }
 private static function e(mixed $v): string {return htmlspecialchars((string)$v,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');}
 private static function money(int $cents): string {return number_format($cents/100,2,',',' ').' MAD';}
 private static function labels(string $kind,string $locale): array {
  $all=[
   'reservation_created'=>['Réservation enregistrée','تم تسجيل الحجز','En attente de paiement','في انتظار الدفع','Votre réservation est enregistrée. Consultez votre compte pour suivre le paiement.','تم تسجيل حجزك. راجع حسابك لمتابعة الدفع.','#8a6116'],
   'payment_confirmed'=>['Vos billets sont prêts !','تذاكرك جاهزة!','Paiement confirmé','تم تأكيد الدفع','Vos billets électroniques sont joints. Présentez chaque QR code à l’entrée et ne le partagez pas.','تذاكرك الإلكترونية مرفقة. قدّم رمز كل تذكرة عند الدخول ولا تشاركه.','#197044'],
   'event_reminder'=>['Votre événement approche !','موعد فعاليتك يقترب!','Dans moins de 24 h','خلال أقل من 24 ساعة','Préparez vos billets et vérifiez les informations de l’événement avant votre départ.','جهّز تذاكرك وتحقق من معلومات الفعالية قبل الانطلاق.','#8a6116'],
   'event_changed'=>['Votre événement a été modifié','تم تعديل فعاليتك','Mise à jour importante','تحديث مهم','L’organisateur a modifié les informations de l’événement. Consultez les informations à jour ci-dessous.','عدّل المنظم معلومات الفعالية. راجع المعلومات المحدثة أدناه.','#255eae'],
   'event_unavailable'=>['Événement retiré du catalogue','تم سحب الفعالية من القائمة','Information importante','معلومات مهمة','Cet événement n’est plus publié. Consultez votre compte pour connaître la suite. Cela ne signifie pas qu’un remboursement est confirmé.','لم تعد الفعالية منشورة. راجع حسابك لمعرفة المستجدات. لا يعني ذلك تأكيد الاسترجاع.','#a02c42'],
   'event_available'=>['Événement de nouveau publié','تم نشر الفعالية مجدداً','Mise à jour','تحديث','L’événement est de nouveau publié. Vérifiez les informations avant votre déplacement.','تم نشر الفعالية مجدداً. تحقق من المعلومات قبل التنقل.','#255eae'],
   'reservation_cancelled'=>['Réservation annulée','تم إلغاء الحجز','Annulée','ملغى','Votre réservation a été annulée. Vous pouvez consulter votre commande dans votre compte.','تم إلغاء حجزك. يمكنك مراجعة طلبك في حسابك.','#a02c42'],
   'reservation_expired'=>['Réservation expirée','انتهت مهلة الحجز','Délai expiré','انتهت المهلة','Le délai de paiement de votre réservation est expiré. Consultez votre compte.','انتهت مهلة دفع حجزك. راجع حسابك.','#a02c42'],
   'refund_requested'=>['Demande de remboursement enregistrée','تم تسجيل طلب الاسترجاع','En cours de traitement','قيد المعالجة','Les billets sélectionnés sont annulés. Le remboursement reste en attente de confirmation. Leurs QR codes ne sont plus valables.','تم إلغاء التذاكر المحددة. الاسترجاع في انتظار التأكيد. رموزها لم تعد صالحة.','#8a6116'],
   'refund_confirmed'=>['Remboursement confirmé','تم تأكيد الاسترجاع','Remboursement confirmé','تم تأكيد الاسترجاع','Le remboursement a été confirmé par l’administration. Consultez votre compte pour les détails.','أكدت الإدارة الاسترجاع. راجع حسابك للاطلاع على التفاصيل.','#197044'],
   'login'=>['Votre code de connexion','رمز تسجيل الدخول','Connexion sécurisée','دخول آمن','Valable 10 minutes. Ne communiquez ce code à personne. Si vous ne l’avez pas demandé, ignorez ce message.','صالح لمدة 10 دقائق. لا تشارك الرمز مع أي شخص. تجاهل الرسالة إن لم تطلبه.','#7543bd'],
   'private_invitation'=>['Vous êtes invité !','أنت مدعو!','Invitation personnelle','دعوة شخصية','Votre invitation personnelle est jointe. Présentez son QR code à l’entrée.','دعوتك الشخصية مرفقة. قدّم رمزها عند الدخول.','#7543bd'],
   'private_reminder'=>['Votre événement approche !','موعد فعاليتك يقترب!','Rappel de votre invitation','تذكير بدعوتك','Pensez à présenter votre invitation personnelle à l’entrée.','تذكر تقديم دعوتك الشخصية عند الدخول.','#8a6116'],
  ];
  if(!isset($all[$kind]))throw new \InvalidArgumentException('Unknown email template');
  $a=$all[$kind];$i=$locale==='ar'?1:0;
  return [$a[$i],$a[2+$i],$a[4+$i],$a[6]];
 }
 public static function order(string $kind,object $o,object $event,?object $refund=null,array $previous=[]): array {
  $locale=self::locale($o->ticket_locale??null);$ar=$locale==='ar';$t=fn($f,$a)=>$ar?$a:$f;
  $details=json_decode($event->ticket_details??'{}',true)?:[];
  $rows=[
   $t('Date','التاريخ')=>(string)$event->date,
   $t('Heure','الوقت')=>(string)($details['time']??''),
   $t('Lieu','المكان')=>implode(' · ',array_filter([self::localized($event->venue??'',$locale),self::localized($event->city??'',$locale),(string)($details['address']??'')])),
  ];
  if($kind==='event_changed'&&$previous){
   $rows=[$t('Ancienne date / heure','التاريخ / الوقت السابق')=>trim(($previous['date']??'').' '.($previous['time']??'')),
    $t('Ancien lieu','المكان السابق')=>implode(' · ',array_filter([self::localized($previous['venue']??'',$locale),self::localized($previous['city']??'',$locale),(string)($previous['address']??'')]))]+$rows;
  }
  if($refund){
   $rows[$t('Billets annulés','التذاكر الملغاة')]=(string)$refund->quantity;
   $rows[$t('Montant initial concerné','المبلغ الأصلي المعني')]=self::money((int)$refund->amount_cents+(int)$refund->fee_cents);
   $rows[$t('Frais d’annulation','رسوم الإلغاء')]=self::money((int)$refund->fee_cents);
   $rows[$t($kind==='refund_confirmed'?'Montant remboursé':'Montant à rembourser',$kind==='refund_confirmed'?'المبلغ المسترجع':'المبلغ المطلوب استرجاعه')]=self::money((int)$refund->amount_cents);
  } elseif(in_array($kind,['reservation_created','payment_confirmed'],true)){
   $qty=max(0,(int)$o->quantity-(int)($o->cancelled_quantity??0));
   $rows[$t('Billets','التذاكر')]=(string)$qty;
   $cat=json_decode($o->ticket_category??'null',true);
   if(is_array($cat))$rows[$t('Tarif','الفئة')]=(string)($cat[$locale]??$cat['fr']??$cat['name']??'');
   $rows[$t($kind==='payment_confirmed'?'Montant payé (commande initiale)':'Total à régler',$kind==='payment_confirmed'?'المبلغ المدفوع (الطلب الأصلي)':'المبلغ المطلوب دفعه')]=self::money((int)$o->quantity*(int)$o->unit_price_cents);
  }
  $rows[$t('Référence','المرجع')]=(string)$o->id;
  $image=(string)($event->image??'');
  $cover=preg_match('#^/(?:api/covers/[a-f0-9]{32}\.(?:jpg|png|webp)|images/(?:music|festival|conference|art)\.jpg)$#D',$image)?self::origin().$image:null;
  $calendar=in_array($kind,['payment_confirmed','event_reminder','event_changed','event_available'],true)&&$event->status==='published'&&preg_match('/^[a-f0-9-]{36}$/D',$event->id)?self::origin().'/'.$locale.'/events/'.$event->id.'#event-calendar':null;
  return self::build($kind,$locale,[
   'name'=>$o->customer,'event'=>self::localized($event->title,$locale),'rows'=>$rows,'cover'=>$cover,'calendar'=>$calendar,'account'=>true,
  ]);
 }
 public static function privateEvent(string $kind,object $g,object $event): array {
  // Reuse the existing invitation PDF language; no new guest field or migration.
  $design=json_decode($event->design??'{}',true)?:[];
  $locale=self::locale($design['locale']??null);$ar=$locale==='ar';
  $rows=[($ar?'التاريخ':'Date')=>$event->date,($ar?'الوقت':'Heure')=>$event->time,($ar?'المكان':'Lieu')=>$event->venue];
  if($design['show_places']??true)$rows[$ar?'عدد المدعوين':'Places']=(string)$g->places;
  if(($design['show_table']??true)&&!empty($g->table_name))$rows[$ar?'الطاولة':'Table']=$g->table_name;
  return self::build($kind,$locale,['name'=>$g->name,'event'=>$event->title,'rows'=>$rows]);
 }
 public static function build(string $kind,string $locale,array $data=[]): array {
  $locale=self::locale($locale);$ar=$locale==='ar';$t=fn($f,$a)=>$ar?$a:$f;$e=fn($v)=>self::e($v);
  [$title,$status,$intro,$accent]=self::labels($kind,$locale);
  $origin=self::origin();$logo=$origin.'/branding/icon-192.png';
  $greeting=isset($data['name'])?$t('Bonjour ','مرحباً ').$data['name'].',':'';
  $text=[$title,$status,$greeting,$intro];$content='';
  if($greeting!=='')$content.='<p style="margin:0 0 14px">'.$e($greeting).'</p>';
  $content.='<p style="margin:0 0 22px;line-height:1.65">'.$e($intro).'</p>';
  if($kind==='login'&&isset($data['code'])&&preg_match('/^\d{6}$/D',(string)$data['code'])){
   $text[]=(string)$data['code'];
   $content.='<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" dir="ltr" bgcolor="#f0e7ff" style="padding:21px;color:#5427a0;font-size:34px;font-weight:bold;letter-spacing:7px;border-radius:12px">'.$e($data['code']).'</td></tr></table>';
  }
  if(!empty($data['event'])){
   $text[]=(string)$data['event'];
   $content.='<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #e1dce9;border-radius:12px;overflow:hidden">';
   if(!empty($data['cover'])&&preg_match('#^'.preg_quote($origin,'#').'/(?:api/covers/[a-f0-9]{32}\.(?:jpg|png|webp)|images/(?:music|festival|conference|art)\.jpg)$#D',$data['cover']))$content.='<tr><td><img src="'.$e($data['cover']).'" alt="" width="520" style="display:block;width:100%;max-width:520px;height:auto;border:0"></td></tr>';
   $content.='<tr><td style="padding:18px"><h2 style="margin:0 0 16px;font-size:20px;color:#211936;overflow-wrap:anywhere">'.$e($data['event']).'</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0">';
   foreach($data['rows']??[] as $label=>$value){if($value===''||$value===null)continue;$text[]=$label.' : '.$value;$content.='<tr><td width="40%" valign="top" style="padding:9px 4px;border-bottom:1px solid #eee9f3;color:#575164;font-size:14px">'.$e($label).'</td><td valign="top" style="padding:9px 4px;border-bottom:1px solid #eee9f3;font-weight:bold;font-size:14px;overflow-wrap:anywhere;word-break:break-word">'.$e($value).'</td></tr>';}
   $content.='</table></td></tr></table>';
  }
  $button=function(string $label,string $url)use($e,&$text){$text[]=$label.' : '.$url;return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:18px"><tr><td align="center" bgcolor="#7543bd" style="border-radius:9px"><a href="'.$e($url).'" style="display:block;padding:15px;color:#ffffff;font-weight:bold;text-decoration:none">'.$e($label).'</a></td></tr></table>';};
  if(!empty($data['account']))$content.=$button($kind==='payment_confirmed'?$t('Accéder à mes billets','الدخول إلى تذاكري'):$t('Accéder à mon compte','الدخول إلى حسابي'),$origin.'/'.$locale.'/account');
  if(!empty($data['calendar'])&&preg_match('#^'.preg_quote($origin.'/'.$locale.'/events/','#').'[a-f0-9-]{36}\#event-calendar$#D',$data['calendar']))$content.=$button($t('Ajouter au calendrier','أضف إلى التقويم'),$data['calendar']);
  $footer=$t('Merci pour votre confiance — L’équipe TIXORA','شكراً لثقتك — فريق تيكسورا');$text[]=$footer;
  $html='<!doctype html><html lang="'.$locale.'" dir="'.($ar?'rtl':'ltr').'"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'.$e($title).'</title></head><body style="margin:0;padding:0;background:#f2eff7;font-family:Arial,Tahoma,sans-serif;color:#211936"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="#f2eff7"><tr><td align="center" style="padding:18px 8px"><table role="presentation" width="580" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:580px;border-radius:14px;overflow:hidden"><tr><td align="center" bgcolor="#171022" style="padding:22px;color:#ffffff"><img src="'.$e($logo).'" alt="" width="44" height="44" style="display:inline-block;vertical-align:middle;border-radius:8px"><span dir="ltr" style="font-size:25px;font-weight:bold;letter-spacing:2px;vertical-align:middle"> TIX<span style="color:#bb84ff">O</span>RA</span></td></tr><tr><td style="padding:25px 20px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:0 0 24px"><span style="display:inline-block;background:#f4effb;color:'.$accent.';padding:9px 13px;border-radius:20px;font-size:13px;font-weight:bold">'.$e($status).'</span><h1 style="margin:13px 0 0;font-size:26px;color:#211936">'.$e($title).'</h1></td></tr></table>'.$content.'</td></tr><tr><td align="center" bgcolor="#171022" style="padding:20px;color:#e5d7fb;font-size:13px">'.$e($footer).'<br><span dir="ltr">TIXORA</span></td></tr></table></td></tr></table></body></html>';
  return ['subject'=>'TIXORA | '.$title,'html'=>$html,'text'=>implode("\n\n",array_filter($text,fn($v)=>$v!==''))];
 }
 public static function send(string $email,array $template,?array $pdf=null): mixed {
  return Mail::mailer('smtp')->send(['html'=>'emails.tixora-html','text'=>'emails.tixora-text'],['html'=>$template['html'],'text'=>$template['text']],function($message)use($email,$template,$pdf){
   $message->to($email)->subject($template['subject']);
   if($pdf)$message->attachData($pdf['bytes'],$pdf['name'],['mime'=>'application/pdf']);
  });
 }
}
