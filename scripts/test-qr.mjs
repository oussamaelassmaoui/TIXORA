import assert from 'node:assert/strict';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import {randomBytes} from 'node:crypto';
for(let i=0;i<12;i++){
 const code=randomBytes(24).toString('hex').toUpperCase();
 const {modules}=QRCode.create(code,{errorCorrectionLevel:'M'});
 const margin=4,scale=8,size=(modules.size+margin*2)*scale;
 const pixels=new Uint8ClampedArray(size*size*4).fill(255);
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const row=Math.floor(y/scale)-margin,col=Math.floor(x/scale)-margin;
  if(row>=0&&col>=0&&row<modules.size&&col<modules.size&&modules.get(row,col)){
   const pos=(y*size+x)*4;pixels[pos]=pixels[pos+1]=pixels[pos+2]=0;
  }
 }
 const decoded=jsQR(pixels,size,size);
 assert.equal(decoded?.data,code);
}
console.log('PASS: 12 EVENTORA ticket codes encoded and decoded offline.');
