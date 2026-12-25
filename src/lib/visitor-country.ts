// Server-side only: public address validation and a country-only provider lookup.
// Never use this approximate location for identity, pricing authorization or access control.
import {isIP,BlockList} from 'node:net';

const excludedV4=new BlockList();
for(const [network,bits] of [['0.0.0.0',8],['10.0.0.0',8],['100.64.0.0',10],['127.0.0.0',8],['169.254.0.0',16],['172.16.0.0',12],['192.0.0.0',24],['192.0.2.0',24],['192.168.0.0',16],['198.18.0.0',15],['198.51.100.0',24],['203.0.113.0',24],['224.0.0.0',4],['240.0.0.0',4]] as [string,number][])excludedV4.addSubnet(network,bits,'ipv4');
const publicV6=new BlockList();
publicV6.addSubnet('2000::',3,'ipv6');
const excludedV6=new BlockList();
excludedV6.addSubnet('2001:db8::',32,'ipv6');
excludedV6.addSubnet('3fff::',20,'ipv6');
export function publicVisitorIP(value:string|null):string|null {
 // Require one sanitized address from the trusted hosting proxy (not a caller supplied chain).
 if(!value||value.length>64)return null;
 let ip=value.trim();
 const version=isIP(ip);
 if(version===6){
  try{ip=new URL('http://['+ip+']/').hostname.slice(1,-1)}catch{return null}
  const mapped=ip.match(/^::ffff:([a-f0-9]{1,4}):([a-f0-9]{1,4})$/i);
  if(mapped){const a=parseInt(mapped[1],16),b=parseInt(mapped[2],16);ip=[a>>8,a&255,b>>8,b&255].join('.');}
 }
 if(isIP(ip)===4)return excludedV4.check(ip,'ipv4')?null:ip;
 if(isIP(ip)===6)return publicV6.check(ip,'ipv6')&&!excludedV6.check(ip,'ipv6')?ip:null;
 return null;
}
export function validCountry(value:unknown):string|null{
 if(typeof value!=='string')return null;
 const code=value.trim().toUpperCase();
 return /^[A-Z]{2}$/.test(code)&&!['XX','ZZ','EU','AP','O1'].includes(code)?code:null;
}
type GeoSettings={token?:string;ipHeader?:string;countryHeader?:string;devCountry?:string;development?:boolean};
export async function detectVisitorCountry(headers:Headers,settings:GeoSettings,request:typeof fetch=fetch):Promise<string|null>{
 // Explicitly opt in to a trusted country header supplied by the hosting provider.
 if(settings.development&&settings.devCountry)return validCountry(settings.devCountry);
 if(settings.countryHeader){const country=validCountry(headers.get(settings.countryHeader));if(country)return country;}
 if(!settings.token?.trim())return null;
 const ip=publicVisitorIP(headers.get(settings.ipHeader||'x-forwarded-for'));
 if(!ip)return null;
 try{
  // No token in URL, no stored IP, no request for ASN/city/coordinates, no redirects.
  const res=await request('https://api.ipinfo.io/lite/'+encodeURIComponent(ip)+'/country_code',{
   headers:{Authorization:'Bearer '+settings.token.trim(),Accept:'text/plain'},
   cache:'no-store',redirect:'error',signal:AbortSignal.timeout(3500)
  });
  if(!res.ok)return null;
  return validCountry(await res.text());
 }catch{return null}
}
