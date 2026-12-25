export class ApiError extends Error {
 constructor(message:string,public status:number){super(message);this.name='ApiError';}
}
export async function api<T>(path:string,method='GET',body?:unknown):Promise<T>{
 const res=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(body!==undefined?{'Content-Type':'application/json'}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const data=await res.json().catch(()=>({message:'API response error'}));
 if(!res.ok)throw new ApiError(data.message??'API error',res.status);
 return data as T;
}
