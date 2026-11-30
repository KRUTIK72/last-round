/* =====================================================================
   LAST ROUND · РЕТРАНСЛЯТОР (relay)
   Глупый и быстрый: не знает ничего про игру. Делает только три вещи:
     1. создаёт комнаты по коду и впускает в них игроков;
     2. пересылает сообщения «как есть» (хосту / всем / одному игроку);
     3. сообщает, кто зашёл и вышел.
   Вся логика игры (попадания, счёт, боты) живёт у хоста — в самой игре.

   Протокол (текстовые кадры WebSocket):
     клиент → сервер, управление:   @{"op":"create"}            — создать комнату (создатель = хост)
                                    @{"op":"join","room":"ABCDE"} — войти в комнату
     клиент → сервер, игра:         <кому>|<любой текст>
                                     кому: h — хосту, a — всем остальным, число — игроку с этим id
     сервер → клиент, управление:   @{"op":"joined","id":N,"host":1,"room":"ABCDE","peers":[...]}
                                    @{"op":"peer+","id":N} / @{"op":"peer-","id":N}
                                    @{"op":"closed"}  (хост вышел — комната закрыта)
                                    @{"op":"err","msg":"..."}
     сервер → клиент, игра:         <откуда>|<тот же текст>
   Запуск:  npm install && node relay.mjs        (порт — переменная PORT, по умолчанию 8080)
   ===================================================================== */
import http from 'http';
import { WebSocketServer } from 'ws';

const PORT = Number(process.env.PORT) || 8080;
const MAX_ROOMS = 200, MAX_PEERS = 8, MAX_MSG = 8 * 1024;
const RATE_CLIENT = 240, RATE_HOST = 900;           // сообщений в секунду (защита от флуда)
const IDLE_MS = 30 * 60 * 1000;                     // комната без сообщений 30 минут — удаляется
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // без похожих символов: 0/O, 1/I

const rooms = new Map();
const stats = { started: Date.now(), roomsMade: 0, peersTotal: 0 };

const server = http.createServer((req, res) => {
  // страница-«пинг»: по ней бесплатный хостинг просыпается, а друзья видят, что сервер жив
  res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  let peers = 0; for (const r of rooms.values()) peers += r.peers.size;
  res.end(`Last Round relay: OK\nкомнат: ${rooms.size}, игроков онлайн: ${peers}\n`);
});
const wss = new WebSocketServer({ server, maxPayload: MAX_MSG, perMessageDeflate: false });

const sendRaw = (ws, s) => { if (ws && ws.readyState === 1 && ws.bufferedAmount < 1 << 20) ws.send(s); };
const sendCtl = (ws, o) => sendRaw(ws, '@' + JSON.stringify(o));
function newCode() {
  for (let n = 0; n < 50; n++) {
    let c = ''; for (let i = 0; i < 5; i++) c += ALPHABET[(Math.random() * ALPHABET.length) | 0];
    if (!rooms.has(c)) return c;
  }
  return null;
}
function leave(ws) {
  const r = ws.room; if (!r) return; ws.room = null; r.peers.delete(ws.pid);
  if (ws.pid === r.hostId) {                        // хост вышел — комнату закрываем
    for (const p of r.peers.values()) { sendCtl(p, { op: 'closed' }); p.room = null; try { p.close(1000, 'host left'); } catch (_) { } }
    r.peers.clear(); rooms.delete(r.code);
  } else for (const p of r.peers.values()) sendCtl(p, { op: 'peer-', id: ws.pid });
}

wss.on('connection', (ws, req) => {
  ws.room = null; ws.pid = 0; ws.alive = true; ws.cnt = 0; ws.cntT = Date.now(); stats.peersTotal++;
  ws.on('pong', () => { ws.alive = true; });
  const timer = setTimeout(() => { if (!ws.room) try { ws.close(1008, 'no hello'); } catch (_) { } }, 10000);   // не представился — отключаем
  ws.on('message', (data, isBinary) => {
    if (isBinary) return; const msg = data.toString(); if (!msg) return;
    const now = Date.now(); if (now - ws.cntT > 1000) { ws.cntT = now; ws.cnt = 0; }
    const limit = ws.room && ws.pid === ws.room.hostId ? RATE_HOST : RATE_CLIENT; if (++ws.cnt > limit) return;
    if (msg.charCodeAt(0) === 64) {                                  // '@' — управление
      let o; try { o = JSON.parse(msg.slice(1)); } catch (_) { return; }
      if (ws.room) return;                                           // уже в комнате
      if (o.op === 'create') {
        if (rooms.size >= MAX_ROOMS) { sendCtl(ws, { op: 'err', msg: 'Сервер переполнен, попробуй позже' }); return; }
        const code = newCode(); if (!code) { sendCtl(ws, { op: 'err', msg: 'Не удалось создать комнату' }); return; }
        const r = { code, hostId: 1, nextId: 2, peers: new Map(), last: now }; ws.pid = 1; ws.room = r; r.peers.set(1, ws); rooms.set(code, r); stats.roomsMade++;
        sendCtl(ws, { op: 'joined', id: 1, host: 1, room: code, peers: [1] });
      } else if (o.op === 'join') {
        const code = String(o.room || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8), r = rooms.get(code);
        if (!r) { sendCtl(ws, { op: 'err', msg: 'Комната «' + code + '» не найдена. Проверь код' }); return; }
        if (r.peers.size >= MAX_PEERS) { sendCtl(ws, { op: 'err', msg: 'Комната заполнена (максимум ' + MAX_PEERS + ')' }); return; }
        const id = r.nextId++; ws.pid = id; ws.room = r; r.last = now; const ids = [...r.peers.keys(), id];
        sendCtl(ws, { op: 'joined', id, host: r.hostId, room: code, peers: ids });
        for (const p of r.peers.values()) sendCtl(p, { op: 'peer+', id }); r.peers.set(id, ws);
      }
      return;
    }
    const r = ws.room; if (!r) return;
    const bar = msg.indexOf('|'); if (bar < 1 || bar > 5) return;     // «кому|текст»
    const dst = msg.slice(0, bar), out = ws.pid + msg.slice(bar); r.last = now;
    if (dst === 'h') { if (ws.pid !== r.hostId) sendRaw(r.peers.get(r.hostId), out); }
    else if (dst === 'a') { for (const p of r.peers.values()) if (p !== ws) sendRaw(p, out); }
    else { const to = Number(dst); if (to > 0 && to !== ws.pid) sendRaw(r.peers.get(to), out); }
  });
  ws.on('close', () => { clearTimeout(timer); leave(ws); });
  ws.on('error', () => { try { ws.terminate(); } catch (_) { } });
});

// проверка «живости»: пинг каждые 20 с (держит соединение на бесплатных хостингах), мёртвых отключаем; чистим заброшенные комнаты
setInterval(() => {
  const now = Date.now();
  for (const ws of wss.clients) { if (!ws.alive) { try { ws.terminate(); } catch (_) { } continue; } ws.alive = false; try { ws.ping(); } catch (_) { } }
  for (const r of rooms.values()) if (now - r.last > IDLE_MS) { for (const p of r.peers.values()) { sendCtl(p, { op: 'closed' }); try { p.close(1000, 'idle'); } catch (_) { } } }
}, 20000).unref?.();

server.listen(PORT, () => console.log(`Last Round relay слушает порт ${PORT}`));
