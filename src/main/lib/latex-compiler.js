const path = require('path');
const fs = require('fs');
const { spawn } = require('child_process');

/**
 * Strip LaTeX primitives that can read/write files or escape to the shell.
 *
 * LaTeX is a Turing-complete macro language: \write18, \input, \include and
 * friends let a malicious document touch the filesystem. AI-generated LaTeX is
 * untrusted input, so these are neutralized before the document ever reaches
 * pdflatex. This is defence-in-depth alongside -no-shell-escape and the
 * network-less Docker compile below.
 */
function sanitizeLatex(tex) {
  if (typeof tex !== 'string') return '';
  return tex
    .replace(/\\write18\b[^\r\n]*/gi, '% [blocked] \\write18')
    .replace(/\\shellescape\b[^\r\n]*/gi, '% [blocked]')
    .replace(/\\input\b[^\r\n]*/gi, '% [blocked] \\input')
    .replace(/\\includeonly\b[^\r\n]*/gi, '% [blocked] \\includeonly')
    .replace(/\\include\b[^\r\n]*/gi, '% [blocked] \\include')
    .replace(/\\openout\b[^\r\n]*/gi, '% [blocked] \\openout')
    .replace(/\\newwrite\b[^\r\n]*/gi, '% [blocked] \\newwrite')
    .replace(/\\read\b[^\r\n]*/gi, '% [blocked] \\read');
}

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
      [
        // Never auto-install packages over the network and never allow shell
        // escape: a crafted document must not be able to reach the OS.
        ...extraArgs.filter((a) => !/installer/i.test(a)),
        '-interaction=nonstopmode',
        '-halt-on-error',
        '-no-shell-escape',
        '--disable-installer',
        '-output-directory',
        dir,
        texPath,
      ],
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
      // nosemgrep: path-join-resolve-traversal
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
        '--network',
        'none', // no network: a malicious document cannot exfiltrate or fetch
        '-v',
        `${dir}:/data`,
        image,
        'pdflatex',
        '-interaction=nonstopmode',
        '-halt-on-error',
        '-no-shell-escape',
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
      // nosemgrep: path-join-resolve-traversal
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

module.exports = { sanitizeLatex, findPdflatex, tryLocalCompile, tryDockerCompile };