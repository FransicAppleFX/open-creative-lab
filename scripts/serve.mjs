import {createServer} from 'node:http';
import {readFile,stat} from 'node:fs/promises';
import path from 'node:path';
import {proxyModelBRequest} from '../worker/bff-proxy.js';

const root=path.resolve('dist'),port=Number(process.env.PORT??4173);
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8'};

async function handleBffProxy(req,res,url){
  const chunks=[];
  if(req.method!=='GET'&&req.method!=='HEAD'){
    for await(const chunk of req) chunks.push(chunk);
  }
  const webReq=new Request(url.toString(),{
    method:req.method,
    headers:req.headers,
    body:chunks.length?Buffer.concat(chunks):undefined,
  });
  const subpath=url.pathname==='/api/chat/completions'?'chat/completions':url.pathname.slice('/api/v1/'.length);
  const webResp=await proxyModelBRequest(webReq,process.env,subpath);
  const outHeaders=Object.fromEntries(webResp.headers.entries());
  res.writeHead(webResp.status,outHeaders);
  if(webResp.body){
    for await(const chunk of webResp.body) res.write(chunk);
  }
  res.end();
}

createServer(async(req,res)=>{
  try{
    const url=new URL(req.url,`http://127.0.0.1:${port}`);
    if(url.pathname.startsWith('/api/v1/')||url.pathname==='/api/chat/completions'){
      await handleBffProxy(req,res,url);
      return;
    }
    const file=path.resolve(root,'.'+decodeURIComponent(url.pathname==='/'?'/index.html':url.pathname));
    if(!file.startsWith(root+path.sep)){res.writeHead(403).end();return;}
    const info=await stat(file);
    if(!info.isFile())throw Error();
    res.writeHead(200,{'Content-Type':types[path.extname(file)]??'application/octet-stream','Cache-Control':'no-store'});
    res.end(await readFile(file));
  }catch{
    res.writeHead(404).end('Not found');
  }
}).listen(port,'127.0.0.1',()=>console.log(`Local: http://127.0.0.1:${port}`));
