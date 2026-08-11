const path = require('path');
const fs = require('fs');
const { sanitizeLatex, tryLocalCompile, tryDockerCompile } = require('../lib/latex-compiler');

/**
 * File dialogs, temp-directory file I/O, and LaTeX compilation/PDF preview.
 * Every path is validated against the temp-directory guard; dialogs write in
 * main so a user-chosen destination is never exposed to the renderer.
 */
module.exports = function registerFilesIpc({
  ipcMain,
  dialog,
  sessionUserId,
  isPathAllowed,
  getMainWindow,
}) {
  /**
   * Open file dialog for CV upload
   * Returns: { path, name, ext, data } | null
   */
  ipcMain.handle('dialog:openCV', async (event) => {
    if (!sessionUserId(event)) return null;
    const result = await dialog.showOpenDialog(getMainWindow(), {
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

  /**
   * Save dialogs write the file in main, so a user-chosen destination path is
   * never exposed to — or forgeable by — the renderer. The default file name is
   * sanitized to plain [a-zA-Z0-9._-] characters before being offered.
   */
  ipcMain.handle('dialog:saveTex', async (_, { name, content }) => {
    const safe = typeof name === 'string' ? name.replace(/[^a-zA-Z0-9._-]/g, '_') : 'cv-tailored.tex';
    const result = await dialog.showSaveDialog(getMainWindow(), {
      title: 'Save LaTeX File',
      defaultPath: safe,
      filters: [{ name: 'LaTeX Files', extensions: ['tex'] }],
    });
    if (result.canceled) return null;
    if (typeof content !== 'string') throw new Error('Invalid content');
    await fs.promises.writeFile(result.filePath, content, 'utf-8');
    return result.filePath;
  });

  ipcMain.handle('dialog:savePDF', async (_, { name, pdfPath }) => {
    const safe = typeof name === 'string' ? name.replace(/[^a-zA-Z0-9._-]/g, '_') : 'cv-tailored.pdf';
    if (typeof pdfPath !== 'string' || !isPathAllowed(pdfPath)) {
      throw new Error('Access denied: path outside allowed directory');
    }
    const result = await dialog.showSaveDialog(getMainWindow(), {
      title: 'Save PDF',
      defaultPath: safe,
      filters: [{ name: 'PDF Files', extensions: ['pdf'] }],
    });
    if (result.canceled) return null;
    const buffer = await fs.promises.readFile(pdfPath);
    await fs.promises.writeFile(result.filePath, buffer);
    return result.filePath;
  });

  // ─── File I/O (restricted to temp directory) ────────────────

  ipcMain.handle('fs:writeFile', async (event, filePath, content, encoding) => {
    if (!sessionUserId(event)) throw new Error('Not authenticated');
    if (!isPathAllowed(filePath)) {
      throw new Error('Access denied: path outside allowed directory');
    }
    await fs.promises.writeFile(filePath, content, encoding || 'utf-8');
    return true;
  });

  ipcMain.handle('fs:readFile', async (event, filePath, encoding) => {
    if (!sessionUserId(event)) throw new Error('Not authenticated');
    if (!isPathAllowed(filePath)) {
      throw new Error('Access denied: path outside allowed directory');
    }
    return await fs.promises.readFile(filePath, encoding || 'utf-8');
  });

  ipcMain.handle('fs:mkdir', async (event, dirPath) => {
    if (!sessionUserId(event)) throw new Error('Not authenticated');
    if (!isPathAllowed(dirPath)) {
      throw new Error('Access denied: path outside allowed directory');
    }
    await fs.promises.mkdir(dirPath, { recursive: true });
    return true;
  });

  // ─── LaTeX Compilation ─────────────────────────────────────

  ipcMain.handle('latex:compile', async (event, texPath) => {
    if (!sessionUserId(event)) throw new Error('Not authenticated');
    if (!isPathAllowed(texPath)) {
      throw new Error('Access denied: path outside allowed directory');
    }

    // Security: texPath already validated by isPathAllowed() above.
    // Extract directory and basename for output paths (no traversal risk since
    // texPath is constrained to the allowed temp directory).
    // nosemgrep: path-join-resolve-traversal
    const dir = path.dirname(path.resolve(texPath));
    // Strip leading dots so the basename component can never be "." or "..",
    // and replace anything that is not a safe filename character.
    const basename = path.basename(texPath, '.tex')
      .replace(/^\.+/, '')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 128);

    // Security: compile a sanitized copy of the (possibly AI-generated) source
    // so file/shell escape macros never reach pdflatex, and the original file is
    // never mutated on disk.
    let texSource;
    try {
      texSource = await fs.promises.readFile(texPath, 'utf-8');
    } catch {
      return { success: false, error: 'Unable to read LaTeX source' };
    }

    // The ".sanitized.tex" suffix guarantees the joined component is never "." or
    // "..", and basename cannot contain separators, so the result stays inside
    // dir, which isPathAllowed() already confined to the temp directory.
    // nosemgrep: path-join-resolve-traversal
    const sanitizedTexPath = path.join(dir, `${basename}.sanitized.tex`);
    if (!isPathAllowed(sanitizedTexPath)) {
      return { success: false, error: 'Access denied: output path outside allowed directory' };
    }
    await fs.promises.writeFile(sanitizedTexPath, sanitizeLatex(texSource), 'utf-8');
    const sanitizedBasename = path.basename(sanitizedTexPath, '.tex');

    // First, check if pdflatex is available locally
    let localResult = await tryLocalCompile(sanitizedTexPath, dir, sanitizedBasename);
    if (localResult.success) return localResult;

    // Retry once with 1s delay if local pdflatex was found
    if (localResult.pdflatexFound) {
      await new Promise((r) => setTimeout(r, 1000));
      localResult = await tryLocalCompile(sanitizedTexPath, dir, sanitizedBasename);
      if (localResult.success) return localResult;
      // Return local compilation log directly if local pdflatex exists but failed
      return {
        success: false,
        error: `LaTeX Compilation Failed (Local pdflatex):\n${localResult.log || ''}`,
        log: localResult.log || '',
      };
    }

    // Fall back to Docker if pdflatex binary was NOT found at all
    return tryDockerCompile(sanitizedTexPath, dir, sanitizedBasename, localResult.log || '');
  });

  // ─── PDF Preview ───────────────────────────────────────────

  ipcMain.handle('latex:getPdfBase64', async (event, pdfPath) => {
    if (!sessionUserId(event)) throw new Error('Not authenticated');
    if (!isPathAllowed(pdfPath)) {
      throw new Error('Access denied: path outside allowed directory');
    }
    if (!fs.existsSync(pdfPath)) return null;
    const buffer = await fs.promises.readFile(pdfPath);
    return buffer.toString('base64');
  });
};