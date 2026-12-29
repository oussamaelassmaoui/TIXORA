// Standard uncompressed ZIP (UTF-8 filenames). PDF bytes are already compressed.
// No PHP zip extension, native Node module, storage or external library required.
export const MAX_PRIVATE_ZIP_BYTES = 64*1024*1024;
export const PRIVATE_ZIP_BATCH=20;
const crcTable=Uint32Array.from({length:256},(_,i)=>{
 let c=i;for(let j=0;j<8;j++)c=(c&1)?0xedb88320^(c>>>1):c>>>1;return c>>>0;
});
function crc32(bytes:Uint8Array):number{
 let c=0xffffffff;for(const v of bytes)c=crcTable[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;
}
export function privateInvitationFilename(name:string,index:number):string{
 const safe=Array.from(name.normalize('NFC').replace(/[^\p{L}\p{M}\p{N} _-]/gu,' ').replace(/\s+/g,' ').trim()).slice(0,80).join('').trim()||'Invite';
 return String(index).padStart(3,'0')+' - '+safe+'.pdf';
}
export function createPrivateInvitationZip(entries:readonly {name:string;bytes:ArrayBuffer}[]):Blob{
 if(!entries.length||entries.length>PRIVATE_ZIP_BATCH)throw new Error('Invalid ZIP batch');
 const encoder=new TextEncoder(),parts:BlobPart[]=[],central:BlobPart[]=[],seen=new Set<string>();
 let offset=0,centralSize=0;
 for(const entry of entries){
  if(!/^\d+ - [\p{L}\p{M}\p{N} _-]+\.pdf$/u.test(entry.name)||seen.has(entry.name))throw new Error('Invalid ZIP filename');
  seen.add(entry.name);
  const name=encoder.encode(entry.name),size=entry.bytes.byteLength,crc=crc32(new Uint8Array(entry.bytes));
  if(!size||size>8*1024*1024)throw new Error('Invalid PDF size');
  const local=new ArrayBuffer(30+name.length),l=new DataView(local);
  l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);
  l.setUint32(14,crc,true);l.setUint32(18,size,true);l.setUint32(22,size,true);l.setUint16(26,name.length,true);
  new Uint8Array(local,30).set(name);
  const directory=new ArrayBuffer(46+name.length),d=new DataView(directory);
  d.setUint32(0,0x02014b50,true);d.setUint16(4,20,true);d.setUint16(6,20,true);d.setUint16(8,0x0800,true);d.setUint16(14,33,true);
  d.setUint32(16,crc,true);d.setUint32(20,size,true);d.setUint32(24,size,true);d.setUint16(28,name.length,true);d.setUint32(42,offset,true);
  new Uint8Array(directory,46).set(name);
  parts.push(local,entry.bytes);central.push(directory);
  offset+=local.byteLength+size;centralSize+=directory.byteLength;
  if(offset+centralSize+22>MAX_PRIVATE_ZIP_BYTES)throw new Error('ZIP too large');
 }
 const end=new ArrayBuffer(22),e=new DataView(end);
 e.setUint32(0,0x06054b50,true);e.setUint16(8,entries.length,true);e.setUint16(10,entries.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);
 return new Blob([...parts,...central,end],{type:'application/zip'});
}
