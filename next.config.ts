import type { NextConfig } from 'next';
const config: NextConfig = {
  poweredByHeader: false,
  ...(process.env.TIXORA_STANDALONE==='1'?{output:'standalone' as const}:{}),
  // Serve already uploaded images directly; avoid a native image optimiser in Workers.
  images: { unoptimized: true },
  async headers() {
    return [{source:'/:path*',headers:[
      {key:'X-Content-Type-Options',value:'nosniff'},
      {key:'X-Frame-Options',value:'DENY'},
      {key:'Referrer-Policy',value:'strict-origin-when-cross-origin'},
      {key:'Permissions-Policy',value:'camera=(self), microphone=(), geolocation=()'},
      ...(process.env.EVENTORA_PUBLIC_ORIGIN?.startsWith('https://')?[{key:'Strict-Transport-Security',value:'max-age=31536000'}]:[]),
    ]},{source:'/sw.js',headers:[
      {key:'Content-Type',value:'application/javascript; charset=utf-8'},
      {key:'Cache-Control',value:'no-cache, no-store, must-revalidate'},
      {key:'Service-Worker-Allowed',value:'/'},
      {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; connect-src 'self'"},
    ]},{source:'/pro-sw.js',headers:[
      {key:'Content-Type',value:'application/javascript; charset=utf-8'},
      {key:'Cache-Control',value:'no-cache, no-store, must-revalidate'},
      {key:'Service-Worker-Allowed',value:'/pro/'},
      {key:'Content-Security-Policy',value:"default-src 'self'; script-src 'self'; connect-src 'self'"},
    ]},{source:'/branding/tixora-pro.webmanifest',headers:[
      {key:'Content-Type',value:'application/manifest+json; charset=utf-8'},
      {key:'Cache-Control',value:'no-cache, must-revalidate'},
    ]},{source:'/branding/tixora.webmanifest',headers:[
      {key:'Content-Type',value:'application/manifest+json; charset=utf-8'},
      {key:'Cache-Control',value:'no-cache, must-revalidate'},
    ]}];
  },
  async redirects() {
    return [{ source: '/', destination: '/fr', permanent: false },{source:'/pro',destination:'/pro/fr',permanent:false}];
  },
};
export default config;
