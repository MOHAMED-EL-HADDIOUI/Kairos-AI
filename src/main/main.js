const {
  app,
  BrowserWindow,
  ipcMain,
  dialog,
  safeStorage,
  Tray,
  Menu,
  Notification,
} = require('electron');
const path = require('path');
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');
const Store = require('electron-store');

const store = new Store({ name: 'kairos-secure' });

let mainWindow;
let tray = null;

// ─── Security: Allowed paths for IPC file operations ─────────
function isPathAllowed(filePath) {
  const resolved = path.resolve(filePath);
  const tempDir = path.join(os.tmpdir(), 'kairos-ai');
  const allowedPrefixes = [tempDir];
  return allowedPrefixes.some((prefix) => resolved.startsWith(prefix));
}

function createTray() {
  try {
    const iconPath = path.join(__dirname, '..', '..', 'assets', 'kairos-logo.png');
    if (fs.existsSync(iconPath)) {
      tray = new Tray(iconPath);
      const contextMenu = Menu.buildFromTemplate([
        { label: 'Show Kairos AI', click: () => mainWindow?.show() },
        { label: 'New AI Chat', click: () => mainWindow?.webContents.send('nav:navigate', 'chat') },
        { type: 'separator' },
        { label: 'Quit Kairos AI', click: () => app.quit() },
      ]);
      tray.setToolTip('Kairos AI Operating System');
      tray.setContextMenu(contextMenu);
    }
  } catch (e) {
    console.warn('Tray icon creation skipped:', e);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 920,
    minWidth: 1100,
    minHeight: 700,
    title: 'Kairos AI',
    frame: false,
    titleBarStyle: 'hidden',
    icon: path.join(__dirname, '..', '..', 'assets', 'kairos-logo.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      plugins: true,
    },
    backgroundColor: '#0a0a0f',
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.setMenuBarVisibility(false);
  createTray();
}

ipcMain.handle('notify:show', async (_, { title, body }) => {
  if (Notification.isSupported()) {
    new Notification({ title: title || 'Kairos AI', body: body || '' }).show();
    return true;
  }
  return false;
});

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ─── File Dialogs ───────────────────────────────────────────
ipcMain.handle('dialog:openCV', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Upload Your CV',
    filters: [
      { name: 'CV Files', extensions: ['pdf', 'md', 'json', 'docx'] },
      { name: 'All Files', extensions: ['*'] },
    ],
    properties: ['openFile'],
  });
  if (result.canceled || result.filePaths.length === 0) return null;
  const filePath = result.filePaths[0];
  const ext = path.extname(filePath).toLowerCase();
  const buffer = await fs.promises.readFile(filePath);
  return {
    path: filePath,
    name: path.basename(filePath),
    ext,
    data: ext === '.pdf' ? buffer.toString('base64') : buffer.toString('utf-8'),
  };
});

ipcMain.handle('dialog:saveTex', async (_, defaultName) => {
  const safe =
    typeof defaultName === 'string'
      ? defaultName.replace(/[^a-zA-Z0-9._-]/g, '_')
      : 'cv-tailored.tex';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save LaTeX File',
    defaultPath: safe,
    filters: [{ name: 'LaTeX Files', extensions: ['tex'] }],
  });
  if (result.canceled) return null;
  return result.filePath;
});

ipcMain.handle('dialog:savePDF', async (_, defaultName) => {
  const safe =
    typeof defaultName === 'string'
      ? defaultName.replace(/[^a-zA-Z0-9._-]/g, '_')
      : 'cv-tailored.pdf';
  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save PDF',
    defaultPath: safe,
    filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
  });
  if (result.canceled) return null;
  return result.filePath;
});

// ─── File I/O (restricted to temp directory) ────────────────
ipcMain.handle('fs:writeFile', async (_, filePath, content, encoding) => {
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.writeFile(filePath, content, encoding || 'utf-8');
  return true;
});

ipcMain.handle('fs:readFile', async (_, filePath, encoding) => {
  if (!isPathAllowed(filePath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  return await fs.promises.readFile(filePath, encoding || 'utf-8');
});

ipcMain.handle('fs:mkdir', async (_, dirPath) => {
  if (!isPathAllowed(dirPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  await fs.promises.mkdir(dirPath, { recursive: true });
  return true;
});

// ─── LaTeX Compilation ─────────────────────────────────────
ipcMain.handle('latex:compile', async (_, texPath) => {
  if (!isPathAllowed(texPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }

  const dir = path.dirname(texPath);
  const basename = path.basename(texPath, '.tex');

  // First, check if pdflatex is available locally
  let localResult = await tryLocalCompile(texPath, dir, basename);
  if (localResult.success) return localResult;

  // Retry once with 1s delay if local pdflatex was found
  if (localResult.pdflatexFound) {
    await new Promise((r) => setTimeout(r, 1000));
    localResult = await tryLocalCompile(texPath, dir, basename);
    if (localResult.success) return localResult;
    // Return local compilation log directly if local pdflatex exists but failed
    return {
      success: false,
      error: `LaTeX Compilation Failed (Local pdflatex):\n${localResult.log || ''}`,
      log: localResult.log || '',
    };
  }

  // Fall back to Docker if pdflatex binary was NOT found at all
  return tryDockerCompile(texPath, dir, basename, localResult.log || '');
});

async function findPdflatex() {
  // Candidates: { bin, extraArgs } — extraArgs are prepended to the compile command
  const candidates = [
    { bin: 'pdflatex.exe', extraArgs: ['--miktex-enable-installer'], pathCheck: false },
    {
      bin: 'C:\\Program Files\\MiKTeX\\miktex\\bin\\x64\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'C:\\Users\\asus\\AppData\\Local\\Programs\\MiKTeX\\miktex\\bin\\x64\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'C:\\Program Files (x86)\\MiKTeX\\miktex\\bin\\pdflatex.exe',
      extraArgs: ['--miktex-enable-installer'],
      pathCheck: true,
    },
    // MiKTeX doesn't always create pdflatex.exe symlinks — fall back to miktex-pdftex.exe
    {
      bin: 'C:\\Users\\asus\\AppData\\Local\\Programs\\MiKTeX\\miktex\\bin\\x64\\miktex-pdftex.exe',
      extraArgs: ['--undump=pdflatex', '--miktex-enable-installer'],
      pathCheck: true,
    },
    {
      bin: 'miktex-pdftex.exe',
      extraArgs: ['--undump=pdflatex', '--miktex-enable-installer'],
      pathCheck: false,
    },
    { bin: 'pdflatex', extraArgs: [], pathCheck: false },
  ];

  for (const { bin, extraArgs, pathCheck } of candidates) {
    if (pathCheck && !fs.existsSync(bin)) continue;
    try {
      const check = spawn(bin, ['--version'], { timeout: 5000, stdio: 'pipe' });
      const found = await new Promise((resolve) => {
        check.on('close', (code) => resolve(code === 0));
        check.on('error', () => resolve(false));
      });
      if (found) {
        console.log(
          'Found pdflatex at:',
          bin,
          extraArgs.length ? `(with ${extraArgs.join(' ')})` : ''
        );
        return { bin, extraArgs };
      }
    } catch {
      // Continue to next candidate
    }
  }
  console.log('pdflatex not found');
  return null;
}

async function tryLocalCompile(texPath, dir, basename) {
  const result = await findPdflatex();

  if (!result) {
    return {
      success: false,
      pdflatexFound: false,
      log: 'pdflatex not found in PATH or common MiKTeX locations',
    };
  }

  const { bin, extraArgs } = result;
  return new Promise((resolve) => {
    const child = spawn(
      bin,
      [...extraArgs, '-interaction=nonstopmode', '-output-directory', dir, texPath],
      {
        cwd: dir,
        timeout: 30000,
      }
    );

    let stdout = '';
    let stderr = '';

    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('close', (code) => {
      const pdfPath = path.join(dir, `${basename}.pdf`);
      if (code === 0 && fs.existsSync(pdfPath)) {
        resolve({ success: true, pdflatexFound: true, pdfPath, log: stdout });
      } else {
        resolve({ success: false, pdflatexFound: true, log: stdout + stderr });
      }
    });

    child.on('error', () => {
      resolve({ success: false, pdflatexFound: true, log: '' });
    });
  });
}
async function tryDockerCompile(texPath, dir, basename, log) {
  const image = 'texlive/texlive:latest';

  // Check if Docker is available
  try {
    const check = spawn('docker', ['info'], { timeout: 10000 });
    await new Promise((resolve, reject) => {
      check.on('close', (code) => (code === 0 ? resolve() : reject()));
      check.on('error', reject);
    });
  } catch {
    return {
      success: false,
      error:
        'pdflatex not found and Docker is not running. Add MiKTeX to your PATH or start Docker.',
      log,
    };
  }

  // Check if image exists locally, pull if not
  const inspect = spawn('docker', ['image', 'inspect', image], { timeout: 10000 });
  const imageExists = await new Promise((resolve) => {
    inspect.on('close', (code) => resolve(code === 0));
    inspect.on('error', () => resolve(false));
  });

  if (!imageExists) {
    // Pull the image with a 10-minute timeout (image is ~3GB)
    const pull = spawn('docker', ['pull', image], { timeout: 600000 });
    const pullResult = await new Promise((resolve) => {
      let pullStderr = '';
      pull.stderr.on('data', (d) => {
        pullStderr += d.toString();
      });
      pull.on('close', (code) => {
        resolve({ success: code === 0, log: pullStderr });
      });
      pull.on('error', () => resolve({ success: false, log: '' }));
    });

    if (!pullResult.success) {
      return {
        success: false,
        error:
          'Failed to pull texlive Docker image (~3GB). Install MiKTeX instead: https://miktex.org/download',
        log: pullResult.log || log,
      };
    }
  }

  // Run the compilation
  return new Promise((resolve) => {
    const child = spawn(
      'docker',
      [
        'run',
        '--rm',
        '-v',
        `${dir}:/data`,
        image,
        'pdflatex',
        '-interaction=nonstopmode',
        '-output-directory=/data',
        `/data/${path.basename(texPath)}`,
      ],
      { timeout: 120000 }
    );

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString();
    });

    child.on('close', (code) => {
      const pdfPath = path.join(dir, `${basename}.pdf`);
      if (code === 0 && fs.existsSync(pdfPath)) {
        resolve({ success: true, pdfPath, log: stdout, via: 'docker' });
      } else {
        resolve({ success: false, error: stderr || stdout || 'Compilation failed', log });
      }
    });

    child.on('error', () => {
      resolve({
        success: false,
        error: 'Docker compilation failed. Check Docker is running and has enough memory.',
        log,
      });
    });
  });
}

// ─── PDF Preview ───────────────────────────────────────────
ipcMain.handle('latex:getPdfBase64', async (_, pdfPath) => {
  if (!isPathAllowed(pdfPath)) {
    throw new Error('Access denied: path outside allowed directory');
  }
  if (!fs.existsSync(pdfPath)) return null;
  const buffer = await fs.promises.readFile(pdfPath);
  return buffer.toString('base64');
});

// ─── Temp Directory ───────────────────────────────────────
ipcMain.handle('app:getTempDir', () => {
  return path.join(os.tmpdir(), 'kairos-ai');
});

// ─── Secure API Key Storage ─────────────────────────────────
ipcMain.handle('secure:getApiKey', () => {
  const encrypted = store.get('apiKey');
  if (!encrypted) return '';
  try {
    const buf = Buffer.from(encrypted, 'base64');
    return safeStorage.decryptString(buf);
  } catch {
    return '';
  }
});

ipcMain.handle('secure:setApiKey', (_, key) => {
  if (!key || typeof key !== 'string') {
    store.delete('apiKey');
    return true;
  }
  const encrypted = safeStorage.encryptString(key);
  store.set('apiKey', encrypted.toString('base64'));
  return true;
});

ipcMain.handle('secure:clearApiKey', () => {
  store.delete('apiKey');
  return true;
});

// ─── Window Controls (frameless) ───────────────────────────
ipcMain.handle('window:close', () => mainWindow?.close());
ipcMain.handle('window:minimize', () => mainWindow?.minimize());
ipcMain.handle('window:maximize', () => {
  if (mainWindow?.isMaximized()) {
    mainWindow.unmaximize();
  } else {
    mainWindow?.maximize();
  }
});
