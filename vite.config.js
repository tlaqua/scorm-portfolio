import { defineConfig } from 'vite';
import { execFile } from 'node:child_process';
import path from 'node:path';

function scormAutoIngestPlugin() {
  let running = false;
  const runIngest = (server) => {
    if (running) return;
    running = true;
    execFile(process.execPath, [path.resolve('scripts/ingest-scorm.mjs')], (err, stdout, stderr) => {
      running = false;
      if (stdout) console.log(stdout.trim());
      if (err) console.error(stderr || err.message);
      else if (server) server.ws.send({ type: 'full-reload' });
    });
  };

  return {
    name: 'scorm-auto-ingest',
    configureServer(server) {
      const zipsDir = path.resolve('scorm-zips');
      server.watcher.add(zipsDir);
      const handle = (file) => {
        if (file.startsWith(zipsDir)) runIngest(server);
      };
      server.watcher.on('add', handle);
      server.watcher.on('change', handle);
      server.watcher.on('unlink', handle);
    }
  };
}

export default defineConfig({
  plugins: [scormAutoIngestPlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 4096
  }
});
