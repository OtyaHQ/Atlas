// Local operator only. Private config/key files, never credentials in argv.
// Archive/digest operations never start an HTTP service or execute providers.
import {openSync,closeSync,readFileSync,fstatSync,constants} from "node:fs";
import {isAbsolute} from "node:path";
import {pathToFileURL} from "node:url";
import {publishAtlasBackup,restoreAtlasBackup,verifyAtlasCopies} from "./cold-archive.mjs";
const fields=Object.freeze({
  backup:["database","keyFile","directories"],
  verify:["directories","digest"],
  restore:["database","keyFile","directory","digest"]
});
function readPrivate(path,cap){
  if(typeof path!=="string"||!isAbsolute(path))throw new Error("Absolute private file required");
  const fd=openSync(path,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
    const s=fstatSync(fd);
    if(!s.isFile()||s.uid!==process.getuid()||(s.mode&0o077)||s.size>cap)throw new Error("Unsafe operator file");
    const data=readFileSync(fd);if(data.length>cap)throw new Error("Operator file too large");return data.toString("utf8");
  }finally{closeSync(fd);}
}
export function runAtlasRecovery(command,configPath){
  if(!Object.hasOwn(fields,command))throw new Error("Unknown Atlas recovery command");
  const config=JSON.parse(readPrivate(configPath,8192));
  if(!config||typeof config!=="object"||Array.isArray(config)||Object.keys(config).length!==fields[command].length||fields[command].some(k=>!Object.hasOwn(config,k)))throw new Error("Invalid Atlas recovery configuration");
  const key=config.keyFile===undefined?undefined:readPrivate(config.keyFile,128).trim();
  if(key!==undefined&&!/^[a-f0-9]{64}$/.test(key))throw new Error("Invalid archive key file");
  if(command==="backup")return publishAtlasBackup({...config,key});
  if(command==="verify")return verifyAtlasCopies(config);
  if(command==="restore")return restoreAtlasBackup({...config,key});
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length!==4)throw new Error("Private recovery configuration required");
    console.log(JSON.stringify(runAtlasRecovery(process.argv[2],process.argv[3])));
  }catch{console.error("Atlas recovery operation failed; inspect the private configuration and backup copies.");process.exitCode=1;}
}
