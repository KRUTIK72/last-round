/* Раздача файлов игры по адресу app://local/... (чистый Node, без Electron — поэтому проверяется тестом).
   Возвращает { file, mime } или null, если путь выходит за папку игры или файла нет. */
const fs = require('fs');
const path = require('path');

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav', '.wasm': 'application/wasm'
};

function resolveRequest(gameDir, urlPathname) {
  let rel;
  try { rel = decodeURIComponent(urlPathname || '/'); } catch (e) { return null; }
  if (rel === '/' || rel === '') rel = '/index.html';
  if (rel.includes('\0')) return null;
  const root = path.resolve(gameDir);
  const file = path.resolve(root, '.' + rel);
  if (file !== root && !file.startsWith(root + path.sep)) return null;   // защита от ../
  let st; try { st = fs.statSync(file); } catch (e) { return null; }
  if (!st.isFile()) return null;
  return { file, mime: MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' };
}

module.exports = { resolveRequest, MIME };
