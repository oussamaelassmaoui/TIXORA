'use client';
import {useEffect,useRef,useState} from 'react';
export function useScanFeedback(){
 const audio=useRef<AudioContext|null>(null);
 const [enabled,setEnabled]=useState(false);
 useEffect(()=>()=>{const ctx=audio.current;audio.current=null;if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{});},[]);
 async function toggle(){
  if(enabled){setEnabled(false);return;}
  try{const ctx=audio.current??new AudioContext();audio.current=ctx;await ctx.resume();setEnabled(ctx.state==='running');}catch{setEnabled(false);}
 }
 function play(result:'valid'|'used'|'invalid'){
  const ctx=audio.current;if(!enabled||!ctx||ctx.state!=='running')return;
  try{const tone=ctx.createOscillator(),gain=ctx.createGain();tone.connect(gain);gain.connect(ctx.destination);
   tone.frequency.value=result==='valid'?880:result==='used'?440:220;
   const start=ctx.currentTime;gain.gain.setValueAtTime(.07,start);gain.gain.exponentialRampToValueAtTime(.001,start+.2);tone.start(start);tone.stop(start+.2);
  }catch{/* Feedback must never interrupt check-in. */}
 }
 return {enabled,toggle,play};
}
