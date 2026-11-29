// Localhost is a secure context for desktop testing. Supply a trusted certificate for LAN XR.
import http from 'node:http';
import https from 'node:https';
import {readFile,realpath} from 'node:fs/promises';
import {extname,resolve,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('./',import.meta.url));
const types={'.js':'text/javascript','.html':'text/html','.webp':'image/webp','.md':'text/plain','.json':'application/json'};
async function serve(req,res){
  try{
    const name=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const path=await realpath(resolve(root,'.'+(name==='/'?'/index.html':name)));
    if(!path.startsWith(resolve(root)+sep))throw Error();
    const data=await readFile(path);
    res.writeHead(200,{'Content-Type':types[extname(path)]||'application/octet-stream'});res.end(data);
  }catch{res.writeHead(404);res.end('Missing file');}
}
const {TLS_CERT,TLS_KEY,PORT=8080}=process.env;
const server=TLS_CERT&&TLS_KEY?https.createServer({cert:await readFile(TLS_CERT),key:await readFile(TLS_KEY)},serve):http.createServer(serve);
server.listen(PORT,()=>console.log('Lantern Run on port '+PORT));
