// Mail server for tests: accepts every message and shows the last one for an address at http://localhost:3043/?to=address
import { createServer as createHttp } from 'node:http';
import { createServer } from 'node:net';

const mails = new Map();
createServer(socket => {
  let text = '', inData = false, to = '';
  const say = line => socket.write(`${line}\r\n`);
  socket.on('error', () => {});
  socket.on('data', chunk => {
    text += chunk;
    for (;;) {
      const end = inData ? '\r\n.\r\n' : '\r\n', at = text.indexOf(end);
      if (at < 0) return;
      const part = text.slice(0, at);
      text = text.slice(at + end.length);
      if (inData) { mails.set(to, part); inData = false; say('250 saved'); continue; }
      const command = part.slice(0, 4).toUpperCase();
      if (command === 'RCPT') {
        to = /<(.*?)>/.exec(part)?.[1] ?? '';
        say(to.startsWith('nomail@') ? '550 refused' : '250 ok');
      } else if (command === 'DATA') { inData = true; say('354 go on'); }
      else if (command === 'QUIT') { say('221 bye'); socket.end(); }
      else say('250 ok');
    }
  });
  say('220 fake');
}).listen(2525);
createHttp((req, res) => res.end(mails.get(new URL(req.url, 'http://x').searchParams.get('to')) ?? '')).listen(3043);
