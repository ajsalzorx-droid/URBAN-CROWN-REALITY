// In-memory stand-in for Cloudinary, used only by compose.test.yaml. Checks the signature like the real one.
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
const files = new Map();
createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (req.method === 'POST') {
    const form = await new Response(Buffer.concat(await Array.fromAsync(req)), { headers: { 'Content-Type': req.headers['content-type'] } }).formData();
    const { file, api_key, signature, ...signed } = Object.fromEntries(form);
    const text = Object.keys(signed).sort().map(k => `${k}=${signed[k]}`).join('&');
    if (api_key !== '123' || Math.abs(Date.now() / 1000 - signed.timestamp) > 3600 || signature !== createHash('sha1').update(`${text}test-secret`).digest('hex')) return res.writeHead(401, { 'x-cld-error': 'Invalid Signature' }).end();
    if (pathname === '/v1_1/demo/image/upload') files.set(signed.public_id, Buffer.from(await file.arrayBuffer()));
    else if (pathname === '/v1_1/demo/image/destroy') files.delete(signed.public_id);
    else return res.writeHead(404).end();
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end('{"result":"ok"}');
  }
  const file = files.get(/^\/demo\/image\/upload\/(?:c_limit,[\w,]+\/)?(.+)\.webp$/.exec(pathname)?.[1]);
  return file ? res.writeHead(200, { 'Content-Type': 'image/webp' }).end(file) : res.writeHead(404).end();
}).listen(3042);
