// Resize new event covers before upload. Existing files and database paths remain unchanged.
export function coverSize(width:number,height:number,max=1920){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1)throw new Error('Image invalide');
 const scale=Math.min(1,max/Math.max(width,height));
 return {width:Math.max(1,Math.round(width*scale)),height:Math.max(1,Math.round(height*scale))};
}
export async function prepareCover(file:File):Promise<string>{
 if(file.size>2000000||!['image/jpeg','image/png'].includes(file.type))throw new Error('Image JPG / PNG : 2 Mo maximum');
 const image=await createImageBitmap(file);
 try{
  if(image.width>5000||image.height>5000)throw new Error('Image : dimensions maximales 5000 × 5000');
  const size=coverSize(image.width,image.height);
  const canvas=document.createElement('canvas');canvas.width=size.width;canvas.height=size.height;
  const ctx=canvas.getContext('2d');if(!ctx)throw new Error('Image indisponible');
  // JPEG for covers: white backing avoids black transparency and strips metadata.
  ctx.fillStyle='#ffffff';ctx.fillRect(0,0,size.width,size.height);ctx.drawImage(image,0,0,size.width,size.height);
  let output=canvas.toDataURL('image/jpeg',0.88).split(',')[1];
  if(output.length>2666664)output=canvas.toDataURL('image/jpeg',0.75).split(',')[1];
  if(!output||output.length>2666664)throw new Error('Image trop volumineuse après optimisation');
  return output;
 }finally{image.close();}
}
