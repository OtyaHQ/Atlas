import { proxyOpointRequest } from "@/lib/server/otya-runtime";
export const dynamic = "force-dynamic";

function upstream(request:Request):string|null{
 const path=new URL(request.url).pathname.slice("/api/otyapoint/operations/".length);
 const method=request.method;
 if(method==="GET"&&["risk","expenses","inventory/reference"].includes(path))return "/v1/operations/"+path;
 if(method==="POST"&&["expenses","stock-transfer"].includes(path))return "/v1/operations/"+path;
 if(method==="POST"&&/^expenses\/[A-Za-z0-9._:-]{1,80}\/review$/.test(path))return "/v1/operations/"+path;
 if(method==="GET"&&["cash/accounts","cash/sessions"].includes(path))return "/v1/"+path;
 if(method==="POST"&&path==="cash/sessions")return "/v1/cash/sessions";
 if(method==="POST"&&/^cash\/sessions\/[A-Za-z0-9._:-]{1,80}\/(submit|review)$/.test(path))return "/v1/"+path;
 return null;
}
async function dispatch(request:Request){
 const path=upstream(request);
 if(!path)return Response.json({error:"not_found"},{status:404,headers:{"cache-control":"no-store"}});
 return proxyOpointRequest(request,path,{requireSameOrigin:request.method==="POST",maxBodyBytes:4096});
}
export const GET=dispatch;
export const POST=dispatch;
