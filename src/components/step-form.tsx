'use client';
import {useRef,useState,type ReactNode,type FormEvent} from 'react';
type Props={locale:'fr'|'ar';className:string;steps:{label:string;content:ReactNode}[];header?:ReactNode;footer?:ReactNode;aside?:ReactNode;onSubmit:(e:FormEvent<HTMLFormElement>)=>void;submitLabel:ReactNode;busy?:boolean;validateStage?:(index:number,form:HTMLFormElement)=>string|undefined};
export default function StepForm({locale,className,steps,header,footer,aside,onSubmit,submitLabel,busy,validateStage}:Props){
 const ar=locale==='ar', [step,setStep]=useState(0),[error,setError]=useState('');const ref=useRef<HTMLFormElement>(null);
 function validate(index:number){
  const form=ref.current;if(!form)return false;
  const panel=form.querySelector<HTMLElement>('[data-wizard-step="'+index+'"]');
  const invalid=Array.from(panel?.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input,select,textarea')??[]).find(x=>!x.checkValidity());
  const message=invalid?.validationMessage||validateStage?.(index,form);
  if(message){setStep(index);setError(message);if(invalid)requestAnimationFrame(()=>{invalid.focus();invalid.reportValidity();});return false;}
  return true;
 }
 function submit(e:FormEvent<HTMLFormElement>){e.preventDefault();if(busy)return;if(step<steps.length-1){if(validate(step)){setError('');setStep(step+1);}return;}for(let i=0;i<steps.length;i++){if(!validate(i))return;}setError('');onSubmit(e);}
 const fields=<>{steps.map((s,i)=><div className="tix-step-panel" data-wizard-step={i} key={i} hidden={step!==i}>{s.content}</div>)}{error&&<p role="alert" className="a-form-error">{error}</p>}{footer}<div className="tix-step-actions">{step>0&&<button type="button" className="a-secondary" disabled={busy} onClick={()=>{setStep(step-1);setError('');}}>{ar?'السابق':'Précédent'}</button>}<button className="btn a-primary" disabled={busy} type="submit">{step===steps.length-1?submitLabel:ar?'التالي':'Suivant'}</button></div></>;
 return <form ref={ref} className={className+' tix-wizard'} noValidate onSubmit={submit}>{header}<div className="v50-step-progress"><span>{ar?"المرحلة":"Étape"} {step+1}/{steps.length}</span><progress aria-label={ar?"تقدم النموذج":"Progression du formulaire"} value={step+1} max={steps.length}/></div><ol className="tix-steps">{steps.map((s,i)=><li key={i} aria-current={i===step?'step':undefined}><button type="button" disabled={busy||i>step} onClick={()=>{setStep(i);setError('');}}><span>{i+1}</span>{s.label}</button></li>)}</ol>{aside?<div className="tix-wizard-layout"><div className="tix-wizard-fields">{fields}</div>{aside}</div>:fields}</form>;
}
