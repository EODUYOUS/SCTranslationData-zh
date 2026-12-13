#!/usr/bin/env node
/**
 * sync-to-r2.mjs — Upgraded from temporal 1.0 asset preparation logic.
 *
 * Pulls and validates ShinyColors stories (with full recursive UI/Spine/atlas/audio dependencies),
 * HD card artwork (produce/support card, fes_card, icon), or local extracted asset folders,
 * and uploads missing items directly to your self-hosted Cloudflare R2 gateway (`https://assets.283-studio.org`).
 *
 * Usage:
 *   set SC_GATEWAY_TOKEN=<your-admin-token>
 *   node tools/sync-to-r2.mjs story produce_events/200302201
 *   node tools/sync-to-r2.mjs card 1040010010 --kind produce
 *   node tools/sync-to-r2.mjs card 2040010290 --kind support
 *   node tools/sync-to-r2.mjs dir "D:\path\to\local\assets"
 */
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';

const DEFAULT_GATEWAY = (process.env.SC_GATEWAY_URL || 'https://assets.283-studio.org').replace(/\/+$/, '');
const DEFAULT_CUSTOM_SOURCE = 'https://service.sc-viewer.top/custom';
const DEFAULT_CACHE_SOURCE = 'https://service.sc-viewer.top/convert/cache';

const PRESERVED_VALUES = new Set(['on', 'off', 'pause', 'resume', 'fade_out', 'rect', 'circle']);
const SPINE_ALIAS = {
  stand_fix: 'stand',
  stand_costume_fix: 'stand_costume',
  stand_flex: 'stand',
  stand_costume_flex: 'stand_costume',
  stand: 'stand',
  stand_costume: 'stand_costume',
  stand_jersey: 'stand_jersey',
  stand_silhouette: 'stand_silhouette',
};
const SPEAKER_ICON_SUB = { 'はづき': '901', '社長': '902' };
const SPEAKER_ICON_MAIN = {
  '真乃': '001', '灯織': '002', 'めぐる': '003', '恋鐘': '004', '摩美々': '005', '咲耶': '006',
  '結華': '007', '霧子': '008', '果穂': '009', 'カホ': '009', '智代子': '010', 'チヨコ': '010',
  '樹里': '011', 'ジュリ': '011', '凛世': '012', 'リンゼ': '012', '夏葉': '013', 'ナツハ': '013',
  '甘奈': '014', '甜花': '015', '千雪': '016', 'あさひ': '017', '冬優子': '018', '愛依': '019',
  '透': '020', '円香': '021', '小糸': '022', '雛菜': '023', 'にちか': '024', '美琴': '025',
  'ルカ': '026', '羽那': '027', 'はるき': '028', 'ルビー': '801', 'かな': '802', 'MEMちょ': '803', 'あかね': '804',
};
const PRODUCER_SPEAKERS = new Set(['プロデューサー', 'Producer', 'producer', '制作人']);

const COMMON_ASSETS = [
  'images/ui/produce_event/parts_event.json',
  'images/ui/start_and_common/parts.json',
  'images/ui/common/parts.json',
  'images/ui/init/parts_pop.json',
  'sounds/se/002.m4a',
  'sounds/se/003.m4a',
  'sounds/se/004.m4a',
  'sounds/se/227.m4a',
  'particles/common/tap_effect/images.json',
  'particles/common/tap_effect/particle.json',
  'particles/common/tap_effect/feather.json',
];

function sanitizeRel(rel) {
  const clean = String(rel || '').replace(/\\/g, '/').replace(/^\/+/, '');
  const parts = clean.split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '.' || p === '..' || /[\u0000-\u001f<>:"|?*#%]/.test(p))) {
    throw new Error(`Invalid asset relative path: ${rel}`);
  }
  return parts.join('/');
}

function dependencyPath(relative, ref) {
  if (typeof ref !== 'string' || !ref.trim()) return null;
  if (ref.startsWith('/assets/')) return sanitizeRel(ref.slice('/assets/'.length));
  if (/^(?:\/|[a-z][a-z0-9+.-]*:)/i.test(ref)) return null;
  return sanitizeRel(path.posix.join(path.posix.dirname(relative), ref));
}

function inspectAssetBytes(bytes, relative) {
  if (!bytes || bytes.byteLength === 0) throw new Error('Empty payload');
  const ext = path.posix.extname(relative).toLowerCase();

  if (ext === '.json') {
    const text = Buffer.from(bytes).toString('utf8').replace(/^\uFEFF/, '');
    const data = JSON.parse(text);
    if (relative.startsWith('json/')) {
      if (!Array.isArray(data) || !data.length) throw new Error('Scenario JSON must be a non-empty array');
      return { tracks: data, dependencies: [] };
    }
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Asset JSON must be an object');
    if (relative.startsWith('spine/')) {
      if (!Array.isArray(data.bones)) throw new Error('Spine JSON missing bones');
      return { dependencies: [relative.replace(/\.json$/i, '.atlas')] };
    }
    const deps = [];
    if (typeof data.meta?.image === 'string') {
      const d = dependencyPath(relative, data.meta.image);
      if (d) deps.push(d);
    }
    if (Array.isArray(data.meta?.related_multi_packs)) {
      for (const p of data.meta.related_multi_packs) {
        const d = dependencyPath(relative, p);
        if (d) deps.push(d);
      }
    }
    return { dependencies: deps };
  }

  if (ext === '.atlas') {
    const atlas = Buffer.from(bytes).toString('utf8').trim();
    const pages = atlas
      .split(/\r?\n(?:[ \t]*\r?\n)+/)
      .map((block) => block.split(/\r?\n/, 1)[0].trim())
      .filter((name) => /\.(png|jpe?g|webp|gif|avif)$/i.test(name));
    if (!pages.length) throw new Error('Spine atlas missing texture page');
    return { dependencies: pages.map((name) => dependencyPath(relative, name)).filter(Boolean) };
  }

  const head = Buffer.from(bytes.subarray(0, 256)).toString('utf8').trimStart();
  if (/^[<{\[]/.test(head)) throw new Error('Binary asset looks like HTML/JSON text');
  return { dependencies: [] };
}

function extractStoryDependencies(tracks) {
  const deps = new Set();
  const fieldTemplates = {
    bg: (id) => `images/event/bg/${id}.jpg`,
    fg: (id) => `images/event/fg/${id}.png`,
    middleFg: (id) => `images/event/fg/${id}.png`,
    bgm: (id) => `sounds/bgm/${id}.m4a`,
    se: (id) => `sounds/se/event/${id}.m4a`,
    voice: (id) => `sounds/voice/events/${id}.m4a`,
    textFrame: (id) => `images/event/text_frame/${id}.png`,
    still: (id) => `images/event/still/${id}.jpg`,
    movie: (id) => `movies/idols/card/${id}.mp4`,
  };

  let maxSelects = 0;
  let curSelects = 0;
  let hasTextFrame = false;

  for (const t of tracks) {
    if (!t || typeof t !== 'object') continue;
    for (const [k, fmt] of Object.entries(fieldTemplates)) {
      if (typeof t[k] === 'string' && t[k] && !PRESERVED_VALUES.has(t[k])) {
        deps.add(sanitizeRel(fmt(t[k])));
        if (k === 'textFrame') {
          hasTextFrame = true;
          deps.add(sanitizeRel(`images/event/log_text_frame/${t[k]}.png`));
        }
      }
    }
    if (t.stillType && t.stillId) {
      if (t.stillType === 'game_event_communications') {
        deps.add(sanitizeRel(`movies/game_event_communications/${t.stillId}.mp4`));
        deps.add(sanitizeRel(`sounds/se/game_event_communications/${t.stillId}.m4a`));
      } else {
        deps.add(sanitizeRel(`images/content/${t.stillType}/card/${t.stillId}.jpg`));
      }
    }
    if (t.charType && t.charId) {
      const cat = SPINE_ALIAS[t.charCategory] || t.charCategory || 'stand';
      deps.add(sanitizeRel(`spine/${t.charType}/${cat}/${t.charId}/data.json`));
    }
    if (typeof t.speaker === 'string' && t.speaker && !PRODUCER_SPEAKERS.has(t.speaker)) {
      if (SPEAKER_ICON_SUB[t.speaker]) {
        deps.add(`images/content/sub_characters/icon_circle_l/${SPEAKER_ICON_SUB[t.speaker]}.png`);
      } else if (SPEAKER_ICON_MAIN[t.speaker]) {
        deps.add(`images/content/characters/icon_circle_l/${SPEAKER_ICON_MAIN[t.speaker]}.png`);
      } else {
        deps.add('images/content/sub_characters/icon_circle_l/801.png');
      }
    }
    if (t.select) {
      curSelects += Array.isArray(t.select) ? t.select.length : 1;
      maxSelects = Math.max(maxSelects, curSelects);
    } else {
      curSelects = 0;
    }
  }

  if (!hasTextFrame) {
    deps.add('images/event/text_frame/001.png');
    deps.add('images/event/log_text_frame/001.png');
  }
  for (let i = 1; i <= Math.min(maxSelects, 5); i += 1) {
    deps.add(`images/event/select_frame/${String(i).padStart(3, '0')}.png`);
  }
  return Array.from(deps);
}

async function existsOnGateway(gateway, rel) {
  const url = `${gateway}/assets/${rel.split('/').map(encodeURIComponent).join('/')}`;
  try {
    const resp = await fetch(url, { method: 'HEAD', signal: AbortSignal.timeout(10_000) });
    return resp.ok && resp.headers.get('X-Asset-Source') === 'r2-hit';
  } catch {
    return false;
  }
}

async function fetchFromSources(rel, sources) {
  const encoded = rel.split('/').map(encodeURIComponent).join('/');
  const errors = [];
  for (const base of sources) {
    const url = `${base.replace(/\/+$/, '')}/${encoded}`;
    try {
      const resp = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!resp.ok || resp.status !== 200) {
        errors.push(`${url} -> HTTP ${resp.status}`);
        continue;
      }
      const bytes = new Uint8Array(await resp.arrayBuffer());
      const inspected = inspectAssetBytes(bytes, rel);
      return { bytes, inspected, sourceUrl: url };
    } catch (err) {
      errors.push(`${url} -> ${err.message}`);
    }
  }
  throw new Error(errors.join(' | '));
}

function guessContentType(rel) {
  const ext = path.posix.extname(rel).toLowerCase();
  if (ext === '.json') return 'application/json; charset=utf-8';
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.webp') return 'image/webp';
  if (ext === '.m4a') return 'audio/mp4';
  if (ext === '.mp3') return 'audio/mpeg';
  if (ext === '.ogg') return 'audio/ogg';
  if (ext === '.wav') return 'audio/wav';
  if (ext === '.mp4') return 'video/mp4';
  if (ext === '.atlas' || ext === '.txt' || ext === '.csv') return 'text/plain; charset=utf-8';
  return 'application/octet-stream';
}

async function uploadToGateway(gateway, token, rel, bytes) {
  const url = `${gateway}/api/upload/${rel.split('/').map(encodeURIComponent).join('/')}`;
  const resp = await fetch(url, {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': guessContentType(rel),
    },
    body: bytes,
    signal: AbortSignal.timeout(120_000),
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => '');
    throw new Error(`Upload ${rel} failed (HTTP ${resp.status}): ${text.slice(0, 160)}`);
  }
  return resp.json();
}

async function syncStory(storySpec, opts) {
  const cleanSpec = storySpec.replace(/\.json$/i, '').replace(/^json\//i, '');
  const relJson = sanitizeRel(`json/${cleanSpec}.json`);
  const sources = [opts.cacheSource, opts.customSource];

  console.log(`[story] Fetching scenario ${relJson}...`);
  const scenario = await fetchFromSources(relJson, sources);
  const initialDeps = [
    ...(opts.skipCommon ? [] : COMMON_ASSETS),
    ...extractStoryDependencies(scenario.inspected.tracks),
  ];

  const seen = new Set(initialDeps);
  const queue = [...initialDeps];
  const stats = { skipped: 0, uploaded: 0, failed: 0 };
  let cursor = 0;

  async function worker() {
    while (cursor < queue.length) {
      const rel = queue[cursor++];
      try {
        if (!opts.force && (await existsOnGateway(opts.gateway, rel))) {
          stats.skipped += 1;
          continue;
        }
        const order = rel.startsWith('json/') || rel.startsWith('images/content/idols/')
          ? [opts.cacheSource, opts.customSource]
          : [opts.customSource, opts.cacheSource];
        const fetched = await fetchFromSources(rel, order);
        for (const dep of fetched.inspected.dependencies) {
          if (!seen.has(dep)) {
            seen.add(dep);
            queue.push(dep);
          }
        }
        if (!opts.dryRun) {
          await uploadToGateway(opts.gateway, opts.token, rel, fetched.bytes);
        }
        stats.uploaded += 1;
      } catch (err) {
        stats.failed += 1;
        console.warn(`  [warn] ${rel}: ${err.message}`);
      }
    }
  }

  console.log(`[story] Syncing ${queue.length} assets (plus recursive atlas/pack dependencies)...`);
  await Promise.all(Array.from({ length: 6 }, () => worker()));

  if (!opts.dryRun) {
    await uploadToGateway(opts.gateway, opts.token, relJson, scenario.bytes);
    stats.uploaded += 1;
  }
  console.log(`[story] Done ${relJson}: uploaded=${stats.uploaded}, skipped(already in R2)=${stats.skipped}, failed=${stats.failed}`);
}

async function syncCard(cardCode, opts) {
  if (!/^\d{6,12}$/.test(cardCode)) {
    throw new Error(`Invalid card code: ${cardCode}`);
  }
  const kind = opts.kind || (cardCode.startsWith('2') ? 'support' : 'produce');
  const paths =
    kind === 'support'
      ? [
          `images/content/support_idols/icon/${cardCode}.png`,
          `images/content/support_idols/card/${cardCode}.jpg`,
        ]
      : [
          `images/content/idols/icon/${cardCode}.png`,
          `images/content/idols/card/${cardCode}.jpg`,
          `images/content/idols/fes_card/${cardCode}.jpg`,
        ];

  let uploaded = 0;
  let skipped = 0;
  for (const rel of paths) {
    if (!opts.force && (await existsOnGateway(opts.gateway, rel))) {
      skipped += 1;
      console.log(`  [skip] ${rel} (already in R2)`);
      continue;
    }
    try {
      const fetched = await fetchFromSources(rel, [opts.cacheSource, opts.customSource]);
      if (!opts.dryRun) {
        await uploadToGateway(opts.gateway, opts.token, rel, fetched.bytes);
      }
      uploaded += 1;
      console.log(`  [ok] ${rel} (${fetched.bytes.byteLength} bytes)`);
    } catch (err) {
      console.warn(`  [miss] ${rel}: ${err.message}`);
    }
  }
  console.log(`[card] Done ${cardCode} (${kind}): uploaded=${uploaded}, skipped=${skipped}`);
}

async function walkLocalFiles(dir, baseDir = dir) {
  const out = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...(await walkLocalFiles(full, baseDir)));
    } else if (entry.isFile()) {
      const rel = path.relative(baseDir, full).replace(/\\/g, '/');
      out.push({ full, rel });
    }
  }
  return out;
}

async function syncLocalDir(folderPath, opts) {
  const resolved = path.resolve(folderPath);
  const info = await stat(resolved);
  if (!info.isDirectory()) throw new Error(`Not a directory: ${resolved}`);
  const files = await walkLocalFiles(resolved);
  console.log(`[dir] Found ${files.length} files in ${resolved}`);

  let uploaded = 0;
  let skipped = 0;
  let failed = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < files.length) {
      const { full, rel } = files[cursor++];
      try {
        const cleanRel = sanitizeRel(rel);
        if (!opts.force && (await existsOnGateway(opts.gateway, cleanRel))) {
          skipped += 1;
          continue;
        }
        const bytes = new Uint8Array(await readFile(full));
        inspectAssetBytes(bytes, cleanRel);
        if (!opts.dryRun) {
          await uploadToGateway(opts.gateway, opts.token, cleanRel, bytes);
        }
        uploaded += 1;
      } catch (err) {
        failed += 1;
        console.warn(`  [warn] ${rel}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: 6 }, () => worker()));
  console.log(`[dir] Done: uploaded=${uploaded}, skipped=${skipped}, failed=${failed}`);
}

function printHelp() {
  console.log(`SC Asset Gateway R2 Sync Tool (upgraded from temporal 1.0)

Usage:
  node tools/sync-to-r2.mjs story <type>/<id>      Sync scenario JSON + all Spine/BG/Audio/UI dependencies to R2
  node tools/sync-to-r2.mjs card <cardCode>        Sync card icon + HD card art (+ fes_card for produce idols)
  node tools/sync-to-r2.mjs dir <localAssetsDir>   Validate and push a local assets folder to R2

Options:
  --gateway <url>    Gateway base URL (default: $SC_GATEWAY_URL or https://assets.283-studio.org)
  --token <secret>   Admin Bearer token (default: $SC_GATEWAY_TOKEN)
  --kind <type>      Card kind: produce | support (auto-detected from leading digit)
  --force            Re-upload even if file already exists in R2
  --skip-common      Skip common UI/SE assets when syncing a story
  --dry-run          Validate and inspect without uploading`);
}

async function main() {
  const { values, positionals } = parseArgs({
    options: {
      gateway: { type: 'string', default: DEFAULT_GATEWAY },
      token: { type: 'string', default: process.env.SC_GATEWAY_TOKEN || '' },
      kind: { type: 'string' },
      'custom-source': { type: 'string', default: DEFAULT_CUSTOM_SOURCE },
      'cache-source': { type: 'string', default: DEFAULT_CACHE_SOURCE },
      force: { type: 'boolean', default: false },
      'skip-common': { type: 'boolean', default: false },
      'dry-run': { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
    allowPositionals: true,
  });

  if (values.help || positionals.length < 2) {
    printHelp();
    process.exitCode = values.help ? 0 : 1;
    return;
  }

  const [cmd, target] = positionals;
  if (!values['dry-run'] && !values.token.trim()) {
    throw new Error('Missing admin token. Pass --token <secret> or set SC_GATEWAY_TOKEN env var.');
  }

  const opts = {
    gateway: values.gateway.replace(/\/+$/, ''),
    token: values.token.trim(),
    kind: values.kind,
    customSource: values['custom-source'],
    cacheSource: values['cache-source'],
    force: values.force,
    skipCommon: values['skip-common'],
    dryRun: values['dry-run'],
  };

  if (cmd === 'story') await syncStory(target, opts);
  else if (cmd === 'card') await syncCard(target, opts);
  else if (cmd === 'dir') await syncLocalDir(target, opts);
  else throw new Error(`Unknown command: ${cmd}`);
}

main().catch((err) => {
  console.error(`[sync-to-r2] Error: ${err.message}`);
  process.exitCode = 1;
});
