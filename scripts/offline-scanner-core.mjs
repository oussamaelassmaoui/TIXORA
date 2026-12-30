// Pure helpers shared by the browser station and Node regression tests.
export const CODE=/^[A-F0-9]{48}$/;
const HASH=/^[a-f0-9]{64}$/;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function validatePack(pack,sessionId,eventId){
 if(!pack||pack.sessionId!==sessionId||pack.eventId!==eventId||!UUID.test(sessionId)||!UUID.test(eventId)||!pack.title||typeof pack.title.fr!=='string'||typeof pack.title.ar!=='string')return false;
 const now=Date.parse(pack.serverNow),exp=Date.parse(pack.expiresAt);
 if(!Number.isFinite(now)||!Number.isFinite(exp)||exp<=now||exp-now>7200000||!Array.isArray(pack.tickets)||!pack.tickets.length||pack.tickets.length>5000)return false;
 const seen=new Set();const ids=new Set();
 for(const ticket of pack.tickets){if(!ticket||typeof ticket.id!=='string'||!/^[1-9][0-9]{0,18}$/.test(ticket.id)||!HASH.test(ticket.hash)||!HASH.test(ticket.proof)||seen.has(ticket.hash)||ids.has(ticket.id))return false;seen.add(ticket.hash);ids.add(ticket.id);}
 return true;
}
export function localScan(state,hash,now,id){
 if(!state||state.kind!=='ready'||state.closing||!Number.isFinite(now)||now<state.lastSeen||now+state.offset>=Date.parse(state.pack.expiresAt))return {result:'expired',state};
 const ticket=state.pack.tickets.find(t=>t.hash===hash);
 if(!ticket)return {result:'invalid',state};
 if(state.entries.some(e=>e.ticketId===ticket.id))return {result:'used',state};
 return {result:'pending',state:{...state,lastSeen:now,entries:[...state.entries,{clientId:id,ticketId:ticket.id,hash:ticket.hash,proof:ticket.proof,status:'pending'}]}};
}
export function applyResults(state,batch,response){
 if(!Array.isArray(response?.results)||response.results.length!==batch.length)return null;
 const result=new Map();
 for(const item of response.results){if(!item||!batch.some(e=>e.clientId===item.clientId)||result.has(item.clientId)||!['valid','used','invalid'].includes(item.result))return null;result.set(item.clientId,item.result);}
 return {...state,entries:state.entries.map(e=>e.status==='pending'&&result.has(e.clientId)?{...e,status:result.get(e.clientId)}:e)};
}
