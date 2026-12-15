'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');

const ROOT_FILES = ['index.html', 'styles.css'];
const ASSET_DIRS = ['js', 'icons'];

function assertExists(targetPath, label) {
  if (!fs.existsSync(targetPath)) {
    throw new Error(`Missing required ${label}: ${path.relative(ROOT, targetPath)}`);
  }
}

function copyDirectory(srcDir, destDir) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  let count = 0;

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);

    if (entry.isDirectory()) {
      count += copyDirectory(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
      count += 1;
    }
  }
  return count;
}

function assertExactCasePath(baseDir, relPath) {
  const cleanRel = relPath.split(/[?#]/)[0].replace(/^\.\//, '');
  if (!cleanRel || /^https?:\/\//i.test(cleanRel) || cleanRel.startsWith('data:')) {
    return;
  }
  const parts = cleanRel.split('/').filter(Boolean);
  let cur = baseDir;
  for (const part of parts) {
    const entries = fs.readdirSync(cur);
    if (!entries.includes(part)) {
      throw new Error(`Broken or case-mismatched asset reference in dist/index.html: "${relPath}"`);
    }
    cur = path.join(cur, part);
  }
  if (!fs.statSync(cur).isFile()) {
    throw new Error(`Referenced asset is not a file: "${relPath}"`);
  }
}

function build() {
  fs.rmSync(DIST, { recursive: true, force: true });
  fs.mkdirSync(DIST, { recursive: true });

  let copiedFiles = 0;

  for (const file of ROOT_FILES) {
    const src = path.join(ROOT, file);
    const dest = path.join(DIST, file);
    assertExists(src, 'root file');
    fs.copyFileSync(src, dest);
    copiedFiles += 1;
  }

  for (const dir of ASSET_DIRS) {
    const srcDir = path.join(ROOT, dir);
    const destDir = path.join(DIST, dir);
    assertExists(srcDir, 'asset directory');
    copiedFiles += copyDirectory(srcDir, destDir);
  }

  const distEntry = path.join(DIST, 'index.html');
  assertExists(distEntry, 'production entrypoint');

  const html = fs.readFileSync(distEntry, 'utf8');
  if (!html.trim()) {
    throw new Error('dist/index.html is empty');
  }
  if (/manifest\.json|serviceWorker|sw\.js/i.test(html)) {
    throw new Error('PWA reference still detected in dist/index.html');
  }

  const refRegex = /(?:src|href)="([^"]+)"/gi;
  let match;
  while ((match = refRegex.exec(html)) !== null) {
    assertExactCasePath(DIST, match[1]);
  }

  console.log(
    `Production build complete -> dist/ (${ROOT_FILES.length} root files, ${ASSET_DIRS.length} asset directories, ${copiedFiles} total files verified)`
  );
}

try {
  build();
} catch (err) {
  console.error('[BUILD_FAILED]', err.message || err);
  process.exit(1);
}
