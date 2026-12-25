import {detectVisitorCountry} from '@/lib/visitor-country';

export const runtime='nodejs';
export const dynamic='force-dynamic';

export async function GET(request:Request){
 const country=await detectVisitorCountry(request.headers,{
  token:process.env.TIXORA_IPINFO_TOKEN,
  ipHeader:process.env.TIXORA_GEO_IP_HEADER,
  countryHeader:process.env.TIXORA_GEO_COUNTRY_HEADER,
  devCountry:process.env.TIXORA_GEO_DEV_COUNTRY,
  development:process.env.NODE_ENV==='development'
 });
 // Per visitor, never cache in a CDN or send the IP/token back to the browser.
 return Response.json({country},{headers:{'Cache-Control':'private, no-store'}});
}
