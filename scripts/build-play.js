// Package the same game as index.html for phones that need a single-file launcher.
import { readFile, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

// Bundle the modular entry point so phones can use one self-contained HTML file.
const { outputFiles } = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false,
});
// Compress and encode the bundle before placing it inside the page shell.
const payload = gzipSync(outputFiles[0].contents, { level: 9 }).toString('base64');
const shell = await readFile('index.html', 'utf8');
const license = await readFile('node_modules/three/LICENSE', 'utf8');
const moduleScripts = /<script type="importmap">[^<]*<\/script>\s*<script type="module" src="\.\/src\/main\.js"><\/script>/;
if (!moduleScripts.test(shell)) throw Error('Could not locate the game entry point in index.html');

// Restore the compressed bundle in the browser and show a clear startup error.
const launcher = `<script type="application/octet-stream" id="engine">${payload}</script><script>
async function loadGame() {
  try {
    const bytes = Uint8Array.from(atob(document.getElementById('engine').textContent), c => c.charCodeAt(0));
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const script = document.createElement('script');
    script.textContent = await new Response(stream).text();
    document.body.append(script);
  } catch (error) {
    document.getElementById('status').textContent = 'Game could not start: ' + error.message;
  }
}
loadGame();
</script>`;
// Replace the modular scripts and retain Three.js's required license notice.
await writeFile('play.html', shell.replace('</head>', `<!-- Three.js license\n${license}\n-->\n</head>`)
  .replace(moduleScripts, () => launcher));
