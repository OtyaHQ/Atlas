// Synthetic cash/retail recovery only. No live DB imports, provider execution,
// cloud credentials, or automatic promotion. Requires an operator-owned private volume.
import {createCipheriv,createDecipheriv,createHash,randomBytes,randomUUID} from "node:crypto";
import {openSync,closeSync,fstatSync,statSync,realpathSync,readFileSync,writeFileSync,fsyncSync,linkSync,unlinkSync,existsSync,constants,mkdirSync,rmdirSync} from "node:fs";
import {join,dirname,basename,isAbsolute} from "node:path";
import {DatabaseSync} from "node:sqlite";
import {EXPECTED_MIGRATIONS} from "../schema/migration-catalog.mjs";
const max=32*1024*1024, aad=Buffer.from("otya-atlas-synthetic-cold-v1");
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const validDigest=value=>typeof value==="string"&&/^[a-f0-9]{64}$/.test(value);
function secret(key){if(!validDigest(key))throw new Error("Separate archive key required");return Buffer.from(key,"hex");}
function privateRoot(path){
  if(typeof path!=="string"||!isAbsolute(path))throw new Error("Absolute private directory required");
  const root=realpathSync(path),s=statSync(root);
  if(!s.isDirectory()||s.uid!==process.getuid()||(s.mode&0o077))throw new Error("Private operator-owned directory required");
  return root;
}
function canonicalFile(path){
  if(typeof path!=="string"||!isAbsolute(path))throw new Error("Absolute database path required");
  return join(privateRoot(dirname(path)),basename(path));
}
function readPrivate(path,limit){
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const s=fstatSync(fd);
    if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)||s.size>limit||s.size<1)throw new Error("Unsafe private file");
    const data=readFileSync(fd);if(data.length!==s.size||data.length>limit)throw new Error("File changed while reading");
    return data;
  }finally{closeSync(fd);}
}
function noSidecars(file){
  for(const suffix of ["-wal","-shm","-journal"])if(existsSync(file+suffix))throw new Error("Stop and checkpoint Atlas before backup");
}
function validate(db){
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='_atlas_rehearsal_marker'").get()||db.prepare("SELECT version FROM _atlas_rehearsal_marker").get()?.version!==1)throw new Error("Synthetic Atlas marker required");
  const ledger=db.prepare("SELECT version,checksum_sha256 FROM opoint_schema_migrations ORDER BY version").all().map(r=>[r.version,r.checksum_sha256]);
  if(JSON.stringify(ledger)!==JSON.stringify(EXPECTED_MIGRATIONS))throw new Error("Atlas migration ledger mismatch");
  const integrity=db.prepare("PRAGMA integrity_check").all();
  if(integrity.length!==1||integrity[0].integrity_check!=="ok"||db.prepare("PRAGMA foreign_key_check").all().length)throw new Error("Atlas database integrity check failed");
  if(db.prepare("SELECT 1 FROM staff_memberships WHERE identity_subject NOT GLOB 'synthetic-*' LIMIT 1").get())throw new Error("Non-synthetic membership present");
  if(db.prepare("SELECT 1 FROM payment_intents WHERE provider_code<>'CASH' LIMIT 1").get())throw new Error("Provider execution state is excluded");
  const invalid=db.prepare("SELECT e.id FROM journal_entries e LEFT JOIN journal_lines l ON e.id=l.journal_entry_id AND e.company_id=l.company_id WHERE e.status IN ('POSTED','REVERSED') GROUP BY e.id HAVING count(l.id)<2 OR coalesce(sum(l.debit_amount),0)<>coalesce(sum(l.credit_amount),0) OR coalesce(sum(l.debit_amount),0)<=0 LIMIT 1").get();
  if(invalid)throw new Error("Unbalanced posted journal");
}
function syncDir(root){const fd=openSync(root,constants.O_RDONLY|constants.O_DIRECTORY);try{fsyncSync(fd);}finally{closeSync(fd);}}
function roots(directories){
  if(!Array.isArray(directories)||directories.length<2||directories.length>8)throw new Error("Two or more independent backup directories required");
  const paths=directories.map(privateRoot);if(new Set(paths).size!==paths.length)throw new Error("Backup directories must be distinct");return paths;
}
function archivePath(root,digest){if(!validDigest(digest))throw new Error("Expected archive digest required");return join(root,digest+".atlas-backup");}
export function createAtlasArchive({database,key}){
  const k=secret(key),file=canonicalFile(database);
  // The same exclusive marker used by the writable rehearsal host prevents
  // either cooperating process from starting while the other is active.
  const lock=file+".writer";
  try{mkdirSync(lock,{mode:0o700});}catch(e){if(e.code==="EEXIST")throw new Error("Stop and checkpoint Atlas before backup");throw e;}
  let db;
  try{
    noSidecars(file);readPrivate(file,max);
    if(statSync(file).nlink!==1)throw new Error("Database hard links are not supported");
    db=new DatabaseSync(file,{enableForeignKeyConstraints:true});
    // Rollback journal mode plus exclusive SQLite transaction prevents another
    // cooperating SQLite writer from changing the file during the read.
    db.exec("PRAGMA busy_timeout=1000; PRAGMA foreign_keys=ON");
    if(db.prepare("PRAGMA journal_mode").get().journal_mode!=="delete")throw new Error("Cold archive requires DELETE journal mode");
    db.exec("BEGIN EXCLUSIVE");
    try{
      validate(db);noSidecars(file);
      const data=readPrivate(file,max),iv=randomBytes(12),c=createCipheriv("aes-256-gcm",k,iv,{authTagLength:16});
      c.setAAD(aad);const archive=Buffer.concat([iv,c.update(data),c.final(),c.getAuthTag()]);
      return {archive,digest:hash(archive)};
    }finally{db.exec("ROLLBACK");}
  }finally{try{db?.close();}finally{rmdirSync(lock);}}
}
export function readAtlasArchive(directory,digest){
  const archive=readPrivate(archivePath(privateRoot(directory),digest),max+28);
  if(archive.length<29||hash(archive)!==digest)throw new Error("Atlas archive digest mismatch");
  return {archive,digest};
}
export function publishAtlasBackup({database,key,directories}){
  const destinations=roots(directories);const {archive,digest}=createAtlasArchive({database,key});
  for(const root of destinations){
    const target=archivePath(root,digest),temp=join(root,".atlas-backup-"+randomUUID());
    const fd=openSync(temp,"wx",0o600);
    try{
      try{writeFileSync(fd,archive);fsyncSync(fd);}finally{closeSync(fd);}
      try{linkSync(temp,target);}catch(e){if(e.code!=="EEXIST")throw e;}
      syncDir(root);readAtlasArchive(root,digest);
    }finally{unlinkSync(temp);syncDir(root);}
  }
  return Object.freeze({digest,bytes:archive.length,copies:destinations.length});
}
export function restoreAtlasArchive({database,key,archive,digest}){
  const k=secret(key);
  if(!Buffer.isBuffer(archive)||archive.length<29||archive.length>max+28||!validDigest(digest)||hash(archive)!==digest)throw new Error("Atlas archive digest mismatch");
  const d=createDecipheriv("aes-256-gcm",k,archive.subarray(0,12),{authTagLength:16});
  d.setAAD(aad);d.setAuthTag(archive.subarray(-16));const data=Buffer.concat([d.update(archive.subarray(12,-16)),d.final()]);
  const file=canonicalFile(database),root=dirname(file);
  // Stage a private file, validate before publishing with no-replace link.
  const temp=join(root,".atlas-restore-"+randomUUID()),fd=openSync(temp,"wx",0o600);
  try{
    try{writeFileSync(fd,data);fsyncSync(fd);}finally{closeSync(fd);}
    const db=new DatabaseSync(temp,{readOnly:true,enableForeignKeyConstraints:true});
    try{validate(db);}finally{db.close();}
    linkSync(temp,file);syncDir(root);
    return Object.freeze({digest,databaseBytes:data.length,restoreVerified:true});
  }finally{unlinkSync(temp);syncDir(root);}
}
export function restoreAtlasBackup({directory,database,key,digest}){
  return restoreAtlasArchive({database,key,...readAtlasArchive(directory,digest)});
}
export function verifyAtlasCopies({directories,digest}){
  const paths=roots(directories);for(const path of paths)readAtlasArchive(path,digest);
  return Object.freeze({digest,copies:paths.length,verified:true});
}
