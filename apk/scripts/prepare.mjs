// Кладёт игру (../web) и локальную копию Three.js в apk/www — оттуда её берёт Capacitor.
import fs from 'fs'; import path from 'path';
const web = path.resolve('../web'), www = path.resolve('www');
if (!fs.existsSync(web + '/index.html')) { console.error('Нет ../web/index.html — сначала собери веб-версию'); process.exit(1); }
fs.rmSync(www, { recursive: true, force: true }); fs.mkdirSync(www + '/vendor', { recursive: true });
for (const f of ['index.html', 'manifest.webmanifest']) fs.copyFileSync(path.join(web, f), path.join(www, f));
fs.cpSync(path.join(web, 'icons'), path.join(www, 'icons'), { recursive: true });
const three = path.resolve('node_modules/three/build/three.module.js');
if (!fs.existsSync(three)) { console.error('Three.js не найден (npm install не выполнен?)'); process.exit(1); }
fs.copyFileSync(three, www + '/vendor/three.module.js');
console.log('www готов:', fs.readdirSync(www).join(', '));
