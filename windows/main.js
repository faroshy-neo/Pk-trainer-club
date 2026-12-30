// PK Trainer Center — Windows desktop app (Electron)
// Serves the exported app (app.html) from a tiny local HTTP server on
// 127.0.0.1 so the app runs offline and localStorage has a stable origin.
const { app, BrowserWindow } = require('electron');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PUBLIC_URL = 'https://muse.ai/s/pk-trainer-club-app-vi6xerxp8bxy3xt/_G_XyRzLpI3qBnrWntqd5GGzlU-QQhU-jeuFjZ7C4C0';
const PORTS = [48721, 48722, 48723, 48724, 48725];
const SCREENSHOT_MODE = process.argv.includes('--screenshot');

let mainWindow = null;

function startServer() {
  const htmlPath = path.join(__dirname, 'app.html');
  let html = null;
  try {
    html = fs.readFileSync(htmlPath);
  } catch (e) {
    console.error('app.html not found, will fall back to public URL:', e.message);
  }

  const server = http.createServer((req, res) => {
    if (req.url === '/' || req.url === '/index.html') {
      if (html) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(html);
      } else {
        res.writeHead(302, { Location: PUBLIC_URL });
        res.end();
      }
    } else if (req.url === '/favicon.ico') {
      res.writeHead(204);
      res.end();
    } else {
      // Serve bundled assets (game covers, dex, maps, icons, i18n) locally
      // so the desktop app does not depend on hotlinks / network for them.
      try {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://127.0.0.1').pathname);
        const filePath = path.normalize(path.join(__dirname, urlPath));
        if (!filePath.startsWith(__dirname + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
          res.writeHead(404); res.end(); return;
        }
        const types = {'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2','.ttf':'font/ttf','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
        res.writeHead(200, {'Content-Type': types[path.extname(filePath).toLowerCase()] || 'application/octet-stream', 'Cache-Control':'public, max-age=86400'});
        fs.createReadStream(filePath).pipe(res);
      } catch (e) { res.writeHead(404); res.end(); }
    }
  });

  return new Promise((resolve) => {
    let tried = 0;
    const tryPort = () => {
      if (tried >= PORTS.length) { resolve(null); return; }
      const port = PORTS[tried++];
      server.once('error', (err) => {
        if (err.code === 'EADDRINUSE') tryPort();
        else { console.error('server error:', err.message); resolve(null); }
      });
      server.listen(port, '127.0.0.1', () => {
        server.removeAllListeners('error');
        resolve(port);
      });
    };
    tryPort();
  });
}

async function createWindow() {
  const port = await startServer();
  const url = port ? `http://127.0.0.1:${port}/` : PUBLIC_URL;
  console.log('Loading:', url);

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 900,
    minHeight: 600,
    title: 'PK Trainer Center',
    icon: path.join(__dirname, 'icon.png'),
    backgroundColor: '#F5E79D',
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true
    }
  });
  mainWindow.setMenu(null);

  mainWindow.webContents.on('did-fail-load', (_e, code, desc) => {
    console.error('did-fail-load', code, desc, '-> falling back to public URL');
    if (mainWindow && mainWindow.webContents.getURL() !== PUBLIC_URL) {
      mainWindow.loadURL(PUBLIC_URL);
    }
  });

  await mainWindow.loadURL(url);
  console.log('Page loaded. Title:', mainWindow.webContents.getTitle());
  console.log('URL:', mainWindow.webContents.getURL());

  if (SCREENSHOT_MODE) {
    // Give the login gate / app a moment to render, then capture and quit.
    setTimeout(async () => {
      try {
        const img = await mainWindow.webContents.capturePage();
        const out = process.env.SCREENSHOT_PATH || '/tmp/pktc-shot.png';
        fs.writeFileSync(out, img.toPNG());
        console.log('Screenshot saved to', out, img.getSize());
      } catch (e) {
        console.error('screenshot failed:', e.message);
      }
      app.quit();
    }, 4000);
  }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});
