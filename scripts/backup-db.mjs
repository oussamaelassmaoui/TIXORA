// MySQL/MariaDB logical backup. Use a private external client option file,
// not a password on the command line. No network services or deletion of old backups.
import {spawn} from 'node:child_process';
import {open, mkdir, rename, unlink, stat} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {randomBytes} from 'node:crypto';
const [optionFile,database,outDir]=process.argv.slice(2);
if(!optionFile||!/^[A-Za-z0-9_]+$/.test(database??'')||!outDir){
  console.error('Usage: node scripts/backup-db.mjs <private-client.cnf> <database> <private-backup-directory>');process.exit(2);
}
const optionPath=resolve(optionFile), output=resolve(outDir);
const configStat=await stat(optionPath);
if(!configStat.isFile()||(process.platform!=='win32'&&(configStat.mode&0o077)!==0))throw new Error('Client option file must be private (chmod 600 on Unix).');
await mkdir(output,{recursive:true,mode:0o700});
if(process.platform!=='win32'&&((await stat(output)).mode&0o077)!==0)throw new Error('Backup directory must be private (chmod 700).');
const filename=database+'-'+new Date().toISOString().replace(/[:.]/g,'-')+'-'+randomBytes(4).toString('hex')+'.sql';
const destination=join(output,filename),temp=destination+'.partial';
const file=await open(temp,'wx',0o600);
try{
 const exit=await new Promise((resolve,reject)=>{
  const child=spawn(process.env.TIXORA_MYSQLDUMP_BINARY||'mysqldump',['--defaults-extra-file='+optionPath,'--single-transaction','--quick','--skip-lock-tables','--databases',database],{stdio:['ignore',file.fd,'ignore'],shell:false});
  child.once('error',reject);child.once('close',resolve);
 });
 await file.sync();await file.close();
 if(exit!==0||(await stat(temp)).size===0)throw new Error('Database dump failed or returned empty output.');
 await rename(temp,destination);
 console.log('Backup written: '+destination);
}catch{await file.close().catch(()=>{});await unlink(temp).catch(()=>{});console.error('Backup failed; no completed archive was created. Check local client configuration.');process.exitCode=1;}
