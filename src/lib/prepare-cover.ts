// Browser-only preprocessing; no native image package or Base64 upload.
export const UPLOAD_IMAGE_LIMIT=400*1024;
export const SOURCE_IMAGE_LIMIT=8*1024*1024;
export const IMAGE_MIMES=['image/jpeg','image/png','image/webp'] as const;
export function coverSize(width:number,height:number,max=1920){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw new Error('Image invalide');
 const scale=Math.min(1,max/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export function checkImage(file:File){
 if(file.size<1||file.size>SOURCE_IMAGE_LIMIT||!IMAGE_MIMES.some(m=>m===file.type))throw new Error('Image JPG / PNG / WebP : 8 Mio maximum avant compression.');
}
function encode(canvas:HTMLCanvasElement,mime:string,quality:number):Promise<Blob|null>{
 return new Promise(resolve=>canvas.toBlob(resolve,mime,quality));
}
export async function prepareCover(file:File,kind:'cover'|'logo'='cover'):Promise<File>{
 checkImage(file);
 let image:ImageBitmap;
 try{image=await createImageBitmap(file);}catch{throw new Error('Image illisible. Choisissez un JPG, PNG ou WebP valide.');}
 try{
  if(image.width>5000||image.height>5000||image.width*image.height>25000000)throw new Error('Image : dimensions maximales 5000 × 5000');
  const canvas=document.createElement('canvas');
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image indisponible');
  for(const scale of [1,.8,.6,.45,.3]){
   const size=coverSize(image.width,image.height,Math.round((kind==='logo'?1024:1920)*scale));
   canvas.width=size.width;canvas.height=size.height;
   ctx.clearRect(0,0,size.width,size.height);
   ctx.drawImage(image,0,0,size.width,size.height);
   for(const quality of [.86,.72,.57]){
    const blob=await encode(canvas,'image/webp',quality);
    if(blob?.type==='image/webp'&&blob.size>0&&blob.size<=UPLOAD_IMAGE_LIMIT)return new File([blob],kind+'.webp',{type:blob.type});
    if(blob?.type!=='image/webp')break;
   }
   // Older browsers may lack the WebP encoder. Preserve transparent logos as PNG if possible.
   if(kind==='logo'){
    const png=await encode(canvas,'image/png',1);
    if(png?.type==='image/png'&&png.size>0&&png.size<=UPLOAD_IMAGE_LIMIT)return new File([png],'logo.png',{type:png.type});
   }
   ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#fff';ctx.fillRect(0,0,size.width,size.height);ctx.globalCompositeOperation='source-over';
   const jpeg=await encode(canvas,'image/jpeg',.72);
   if(jpeg?.type==='image/jpeg'&&jpeg.size>0&&jpeg.size<=UPLOAD_IMAGE_LIMIT)return new File([jpeg],kind+'.jpg',{type:jpeg.type});
  }
  throw new Error('Image trop volumineuse après optimisation (400 Kio maximum).');
 }finally{image.close();}
}
export function imageForm(metadata:object,files:Record<string,File|undefined>):FormData{
 const form=new FormData();form.set('metadata',JSON.stringify(metadata));
 for(const [key,file] of Object.entries(files))if(file)form.set(key,file,file.name);
 return form;
}
