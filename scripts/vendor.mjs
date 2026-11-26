// Кладёт локальную копию Three.js в game/vendor, чтобы игра работала без интернета.
import fs from 'fs';
import path from 'path';

const src = path.resolve('node_modules/three/build/three.module.js');
const dst = path.resolve('game/vendor/three.module.js');
if (!fs.existsSync(src)) {
  console.error('Three.js не найден. Сначала выполни:  npm install');
  process.exit(1);
}
fs.mkdirSync(path.dirname(dst), { recursive: true });
fs.copyFileSync(src, dst);
console.log('Three.js скопирован →', dst);
