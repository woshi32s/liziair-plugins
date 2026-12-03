#!/usr/bin/env node
/**
 * sync-modules.mjs —— 一键同步 LIZI 主仓库源码到 liziair-plugins 热更新目录
 *
 * 用法：
 *   node sync-modules.mjs                    # 同步所有模块，文件有变化时自动递增 patch 版本
 *   node sync-modules.mjs --bump ringescape  # 强制递增指定模块版本号
 *   node sync-modules.mjs --add-stage 542-glass.html  # 快速把任意视觉形态加入热更新清单
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const REPO_DIR = path.dirname(fileURLToPath(import.meta.url));
const SRC_ROOT = process.env.LIZI_SRC_DIR || path.resolve(REPO_DIR, '..', 'music-player');
const MANIFEST_FILE = path.join(REPO_DIR, 'modules-manifest.json');
const REGISTRY_FILE = path.join(REPO_DIR, 'registry.json');
const MODULES_OUT = path.join(REPO_DIR, 'modules');

const TEXT_EXTS = new Set(['.html', '.js', '.mjs', '.cjs', '.css', '.json', '.svg', '.txt', '.md']);

function isTextFile(filePath) {
  return TEXT_EXTS.has(path.extname(filePath).toLowerCase());
}

function normalizeBuffer(filePath, raw) {
  if (!isTextFile(filePath)) return raw;
  /* 统一转成 LF，确保本地计算的 SHA-256 与 GitHub/jsDelivr (.gitattributes eol=lf) 100% 一致 */
  const text = raw.toString('utf8').replace(/\r\n/g, '\n');
  return Buffer.from(text, 'utf8');
}

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function computeModuleContentHash(fileEntries) {
  const lines = (fileEntries || [])
    .filter((f) => f && f.target && f.sha256)
    .map((f) => `${String(f.target).replace(/\\/g, '/').replace(/^\/+/, '')}:${String(f.sha256).toLowerCase()}`)
    .sort();
  return lines.length ? crypto.createHash('sha256').update(lines.join('\n'), 'utf8').digest('hex') : '';
}

function bumpPatch(ver) {
  const parts = String(ver || '1.2.0').replace(/^v/i, '').split('.').map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  parts[2] += 1;
  return parts.slice(0, 3).join('.');
}

function expandSourcePattern(pattern) {
  const norm = String(pattern || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const out = [];
  if (norm.endsWith('/**')) {
    const relDir = norm.slice(0, -3);
    const absDir = path.join(SRC_ROOT, relDir);
    if (!fs.existsSync(absDir)) return out;
    const walk = (d) => {
      for (const name of fs.readdirSync(d).sort()) {
        if (name.includes('.bak') || name.startsWith('previews.bak') || name === 'node_modules' || name === '.auth-state' || name === '.cache') continue;
        if (/^\.(?:port|log|auth-|session|netease-device|client)/.test(name)) continue;
        const p = path.join(d, name);
        const st = fs.statSync(p);
        if (st.isDirectory()) walk(p);
        else if (st.isFile() && !/\.(?:exe|dll|so|dylib|node|md)$/i.test(name)) {
          out.push(path.relative(SRC_ROOT, p).replace(/\\/g, '/'));
        }
      }
    };
    walk(absDir);
  } else {
    const abs = path.join(SRC_ROOT, norm);
    if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
      out.push(norm);
    }
  }
  return out;
}

function toHotTarget(srcRel) {
  if (srcRel.startsWith('public/')) return srcRel.slice('public/'.length);
  if (srcRel.startsWith('services/')) return srcRel;
  throw new Error(`不支持的源路径（必须在 public/ 或 services/ 下）：${srcRel}`);
}

const args = process.argv.slice(2);
const forceBumpIds = new Set();
let addStageFile = '';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--bump' && args[i + 1]) forceBumpIds.add(args[++i]);
  else if (args[i] === '--add-stage' && args[i + 1]) addStageFile = args[++i];
}

const manifest = JSON.parse(fs.readFileSync(MANIFEST_FILE, 'utf8'));

if (addStageFile) {
  const cleanName = path.basename(addStageFile);
  const srcRel = `public/stages/${cleanName}`;
  if (!fs.existsSync(path.join(SRC_ROOT, srcRel))) {
    console.error('找不到形态文件：', path.join(SRC_ROOT, srcRel));
    process.exit(1);
  }
  const stageId = 'stage-' + cleanName.replace(/\.html$/i, '').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  if (!manifest.modules.some((m) => m.id === stageId)) {
    manifest.modules.push({
      id: stageId,
      name: `形态 · ${cleanName.replace(/\.html$/i, '')}`,
      scope: 'stages',
      platform: 'all',
      minAppVersion: manifest.appVersion || '1.2.0',
      notes: '视觉形态独立热更新',
      sources: [srcRel],
    });
    fs.writeFileSync(MANIFEST_FILE, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
    console.log('[sync] 已添加到 modules-manifest.json:', stageId);
  }
}

const registry = JSON.parse(fs.readFileSync(REGISTRY_FILE, 'utf8'));
const prevModules = new Map((Array.isArray(registry.modules) ? registry.modules : []).map((m) => [m.id, m]));

fs.mkdirSync(MODULES_OUT, { recursive: true });
const nextModules = [];
let totalFiles = 0;
let changedCount = 0;

for (const def of manifest.modules) {
  const srcSet = new Set();
  for (const pat of def.sources || []) {
    for (const rel of expandSourcePattern(pat)) srcSet.add(rel);
  }
  const srcList = Array.from(srcSet).sort();
  if (!srcList.length) {
    console.warn(`[sync] 跳过空模块 ${def.id}`);
    continue;
  }

  const prev = prevModules.get(def.id);
  const prevHashMap = new Map(((prev && prev.files) || []).map((f) => [f.target, f.sha256]));
  const modOutDir = path.join(MODULES_OUT, def.id);
  fs.rmSync(modOutDir, { recursive: true, force: true });

  const fileEntries = [];
  let contentChanged = !prev || prevHashMap.size !== srcList.length;

  for (const srcRel of srcList) {
    const target = toHotTarget(srcRel);
    const raw = fs.readFileSync(path.join(SRC_ROOT, srcRel));
    const buf = normalizeBuffer(srcRel, raw);
    const hash = sha256(buf);
    const outRel = `modules/${def.id}/${target}`;
    const outAbs = path.join(REPO_DIR, outRel);
    fs.mkdirSync(path.dirname(outAbs), { recursive: true });
    fs.writeFileSync(outAbs, buf);
    if (prevHashMap.get(target) !== hash) contentChanged = true;
    fileEntries.push({
      target,
      path: outRel,
      sha256: hash,
      bytes: buf.length,
    });
    totalFiles++;
  }

  const contentHash = computeModuleContentHash(fileEntries);
  const baseVersion = manifest.appVersion || '1.2.0';
  /* 以后每次热更新默认保持版本号不变（通过 contentHash 静默比对触发更新）；仅显式传 --bump 时递增 */
  let version = baseVersion;
  if (forceBumpIds.has(def.id)) {
    version = bumpPatch((prev && prev.version) || baseVersion);
  }
  if (contentChanged) changedCount++;

  nextModules.push({
    id: def.id,
    name: def.name,
    scope: def.scope || 'tools',
    platform: def.platform || 'all',
    minAppVersion: def.minAppVersion || baseVersion,
    version,
    contentHash,
    notes: def.notes || '',
    files: fileEntries,
  });
}

registry.revision = (Number(registry.revision) || 0) + 1;
registry.updatedAt = new Date().toISOString().slice(0, 10);
registry.modules = nextModules;
fs.writeFileSync(REGISTRY_FILE, JSON.stringify(registry, null, 2) + '\n', 'utf8');

if (args.includes('--write-baseline')) {
  const baseline = {
    appVersion: manifest.appVersion || '1.2.0',
    generatedAt: new Date().toISOString(),
    modules: Object.fromEntries(nextModules.map((m) => [m.id, m.contentHash])),
  };
  const baselinePath = path.join(SRC_ROOT, 'desktop', 'hot-baseline.json');
  fs.writeFileSync(baselinePath, JSON.stringify(baseline, null, 2) + '\n', 'utf8');
  console.log(`[sync] 已写入内置基线指纹：${baselinePath}（${nextModules.length} 项）`);
}

console.log(`[sync] 完成：revision=${registry.revision}，${nextModules.length} 个热更模块，共 ${totalFiles} 个文件，内容变动 ${changedCount} 项（版本号保持 ${manifest.appVersion || '1.2.0'} 不变）`);

if (args.includes('--purge')) {
  const https = await import('node:https');
  const purgeUrl = 'https://purge.jsdelivr.net/gh/woshi32s/liziair-plugins@main/registry.json';
  await new Promise((resolve) => {
    const req = https.get(purgeUrl, { timeout: 6000 }, (res) => {
      res.resume();
      console.log(`[purge] jsDelivr registry.json -> HTTP ${res.statusCode}`);
      resolve();
    });
    req.on('timeout', () => { req.destroy(); console.log('[purge] jsDelivr timeout'); resolve(); });
    req.on('error', (e) => { console.log('[purge] jsDelivr err:', e.message); resolve(); });
  });
}
