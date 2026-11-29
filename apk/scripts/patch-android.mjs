// Правит созданный Capacitor'ом проект Android: горизонтальная ориентация, полный экран, иконка, разрешения.
// Каждая правка независима: если шаблон Capacitor изменится и что-то не найдётся — пишем предупреждение, а сборка идёт дальше.
import fs from 'fs'; import path from 'path';
const base = path.resolve(process.argv[2] || 'android'), main = path.join(base, 'app/src/main'), res = path.join(main, 'res');
const warn = m => console.warn('⚠ ' + m), ok = m => console.log('✓ ' + m);
const rd = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : null;
// 1) манифест: ландшафт + вибрация + «не гасить экран»
{
  const f = path.join(main, 'AndroidManifest.xml'); let x = rd(f);
  if (!x) warn('нет AndroidManifest.xml'); else {
    if (!/screenOrientation=/.test(x)) { x = x.replace(/<activity\b/, '<activity android:screenOrientation="sensorLandscape"'); ok('ориентация: sensorLandscape'); }
    for (const p of ['VIBRATE', 'WAKE_LOCK']) if (!x.includes('android.permission.' + p)) x = x.replace('</manifest>', `    <uses-permission android:name="android.permission.${p}" />\n</manifest>`);
    fs.writeFileSync(f, x);
  }
}
// 2) тема: полный экран и вырез камеры
{
  const f = path.join(res, 'values/styles.xml'); let x = rd(f), n = 0;
  if (!x) warn('нет res/values/styles.xml'); else {
    x = x.replace(/(<style name="AppTheme(?:\.NoActionBar)?"[^>]*>)/g, (m) => { n++; return m + '\n        <item name="android:windowFullscreen">true</item>\n        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>'; });
    if (n) { fs.writeFileSync(f, x); ok('тема: полный экран (' + n + ' стиля)'); } else warn('стили AppTheme не найдены — полный экран не включён');
  }
}
// 3) иконка: подменяем PNG-значки и убираем адаптивные xml, чтобы использовалась наша иконка
{
  let c = 0; const src = path.resolve('res');
  for (const d of fs.existsSync(src) ? fs.readdirSync(src) : []) {
    const to = path.join(res, 'mipmap-' + d); if (!fs.existsSync(to)) continue;
    for (const n of ['ic_launcher.png', 'ic_launcher_round.png']) if (fs.existsSync(path.join(src, d, n))) { fs.copyFileSync(path.join(src, d, n), path.join(to, n)); c++; }
  }
  for (const n of ['ic_launcher.xml', 'ic_launcher_round.xml']) { const p = path.join(res, 'mipmap-anydpi-v26', n); if (fs.existsSync(p)) fs.rmSync(p); }
  c ? ok('иконка заменена (' + c + ' файлов)') : warn('иконка не заменена');
}
