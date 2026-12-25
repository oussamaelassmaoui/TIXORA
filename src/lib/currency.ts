// Display-only currency conversion. Booking/payment amounts remain integer MAD cents.
export const currencies=['MAD','EUR','USD','GBP','CHF','CAD','AUD','NZD','SAR','AED','QAR','KWD','DZD','TND','EGP','TRY','JPY','CNY','INR','KRW','BRL','MXN','SEK','NOK','DKK','PLN','CZK','HUF','RON','RUB','UAH','ZAR','IDR','MYR','THB','XOF','XAF','ILS','PKR','BDT','VND'] as const;
export type Currency=typeof currencies[number];
export type CurrencyRate={rate:number;date:string};
export type RateSnapshot={base:'MAD';source:'Frankfurter';checkedAt:number|null;stale:boolean;rates:Partial<Record<Currency,CurrencyRate>>};
export const isCurrency=(value:unknown):value is Currency=>typeof value==='string'&&(currencies as readonly string[]).includes(value);
const byRegion:Record<string,Currency>={
 MA:'MAD',FR:'EUR',ES:'EUR',DE:'EUR',IT:'EUR',PT:'EUR',BE:'EUR',NL:'EUR',AT:'EUR',IE:'EUR',FI:'EUR',GR:'EUR',LU:'EUR',SK:'EUR',SI:'EUR',HR:'EUR',EE:'EUR',LV:'EUR',LT:'EUR',CY:'EUR',MT:'EUR',
 GB:'GBP',US:'USD',CH:'CHF',CA:'CAD',AU:'AUD',NZ:'NZD',SA:'SAR',AE:'AED',QA:'QAR',KW:'KWD',DZ:'DZD',TN:'TND',EG:'EGP',TR:'TRY',JP:'JPY',CN:'CNY',IN:'INR',KR:'KRW',BR:'BRL',MX:'MXN',SE:'SEK',NO:'NOK',DK:'DKK',PL:'PLN',CZ:'CZK',HU:'HUF',RO:'RON',RU:'RUB',UA:'UAH',ZA:'ZAR',ID:'IDR',MY:'MYR',TH:'THB',SN:'XOF',CI:'XOF',ML:'XOF',CM:'XAF',GA:'XAF',IL:'ILS',PK:'PKR',BD:'BDT',VN:'VND'
};
export type CurrencyPreference=Currency|'auto';
export function currencyForCountry(country:unknown):Currency {
 if(typeof country!=='string')return 'MAD';
 const code=country.trim().toUpperCase();
 return Object.hasOwn(byRegion,code)?byRegion[code]:'MAD';
}
export function requestedCurrency(preference:unknown,country:unknown):Currency{
 return isCurrency(preference)?preference:currencyForCountry(country);
}
export function formatMad(cents:number,language:string):string {
 return money(cents/100,'MAD',language);
}
function money(value:number,currency:Currency,language:string):string {
 try{return new Intl.NumberFormat(language,{style:'currency',currency,currencyDisplay:'code'}).format(value);}
 catch{return new Intl.NumberFormat('fr-MA',{style:'currency',currency,currencyDisplay:'code'}).format(value);}
}
export function estimatedPrice(cents:number,currency:Currency,rate:CurrencyRate|undefined,language:string):string {
 if(currency==='MAD'||!rate||!Number.isFinite(rate.rate)||rate.rate<=0)return formatMad(cents,language);
 return '≈ '+money(cents/100*rate.rate,currency,language);
}
const DAY=86400000;
export function normalizeSnapshot(value:unknown,now=Date.now()):RateSnapshot|null {
 if(!value||typeof value!=='object')return null;
 const x=value as Partial<RateSnapshot>;
 if(x.base!=='MAD'||x.source!=='Frankfurter'||typeof x.checkedAt!=='number'||!Number.isFinite(x.checkedAt)||x.checkedAt*1000>now+60000||x.checkedAt*1000<now-7*DAY||!x.rates||typeof x.rates!=='object')return null;
 const rates:RateSnapshot['rates']={};
 const today=Date.parse(new Date(now).toISOString().slice(0,10)+'T00:00:00Z');
 for(const code of currencies){
  if(code==='MAD')continue;
  const r=x.rates[code];
  if(!r||typeof r.rate!=='number'||!Number.isFinite(r.rate)||r.rate<=0||r.rate>1e9||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date))continue;
  const date=Date.parse(r.date+'T00:00:00Z');
  if(!Number.isFinite(date)||new Date(date).toISOString().slice(0,10)!==r.date||date>today||date<today-7*DAY)continue;
  rates[code]=r;
 }
 return {base:'MAD',source:'Frankfurter',checkedAt:x.checkedAt,stale:x.stale===true||x.checkedAt*1000<=now-DAY,rates};
}
