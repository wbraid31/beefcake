import { defineConfig } from 'vite'; import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(f => f.isDirectory() ? walk(path.join(d, f.name)) : path.join(d, f.name));
export default defineConfig({ base: './', build: { target: 'es2022', chunkSizeWarningLimit: 2000 }, plugins: [{ name: 'offline', apply: 'build', closeBundle() {
  const files = walk('dist').filter(f => !/\.map$|sw\.js$/.test(f)).sort(), h = crypto.createHash('sha256'); files.forEach(f => h.update(f).update(fs.readFileSync(f)));
  const list = ['./', ...files.map(f => './' + path.relative('dist', f).split(path.sep).join('/')).filter(f => f !== './index.html')];
  fs.writeFileSync('dist/sw.js', fs.readFileSync('src/sw.js', 'utf8').replace('__VERSION__', h.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list)));
} }] });
