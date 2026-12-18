import fs from 'node:fs';
import path from 'node:path';
import AdmZip from 'adm-zip';
import { XMLParser } from 'fast-xml-parser';

const ROOT = process.cwd();
const ZIPS_DIR = path.join(ROOT, 'scorm-zips');
const PUBLIC_DIR = path.join(ROOT, 'public');
const SCORM_OUT_DIR = path.join(PUBLIC_DIR, 'scorm');
const CATALOG_PATH = path.join(PUBLIC_DIR, 'scorm-catalog.json');

const LIB_SIGNATURES = [
  { name: 'Three.js', regex: /\bthree(\.min|\.module)?\.js|THREE\.(Scene|WebGLRenderer|PerspectiveCamera)/i },
  { name: 'Matter.js', regex: /\bmatter(\.min)?\.js|Matter\.(Engine|World|Bodies|Composite)/i },
  { name: 'p5.js', regex: /\bp5(\.min)?\.js|new\s+p5\s*\(|createCanvas\s*\(/i },
  { name: 'Chart.js', regex: /\bchart(\.umd|\.min)?\.js|new\s+Chart\s*\(/i },
  { name: 'GSAP', regex: /\bgsap(\.min)?\.js|gsap\.(to|from|fromTo|timeline)\s*\(/i },
  { name: 'Rive', regex: /@rive-app|rive\.wasm|\.riv["'`]|new\s+rive\.Rive/i }
];

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: true,
  trimValues: true
});

function slugify(name) {
  return name
    .replace(/\.zip$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'lesson';
}

function toArray(val) {
  if (!val) return [];
  return Array.isArray(val) ? val : [val];
}

function safeExtractZip(zipPath, targetDir) {
  const zip = new AdmZip(zipPath);
  const resolvedTarget = path.resolve(targetDir);
  fs.mkdirSync(resolvedTarget, { recursive: true });

  let fileCount = 0;
  let totalBytes = 0;

  for (const entry of zip.getEntries()) {
    const cleanName = entry.entryName.replace(/^\/+/, '');
    if (!cleanName || cleanName.startsWith('__MACOSX/')) continue;

    const destPath = path.resolve(resolvedTarget, cleanName);
    if (!destPath.startsWith(resolvedTarget + path.sep) && destPath !== resolvedTarget) {
      throw new Error(`Unsafe zip entry path detected: ${entry.entryName}`);
    }

    if (entry.isDirectory) {
      fs.mkdirSync(destPath, { recursive: true });
    } else {
      fs.mkdirSync(path.dirname(destPath), { recursive: true });
      const data = entry.getData();
      fs.writeFileSync(destPath, data);
      fileCount++;
      totalBytes += data.length;
    }
  }

  return { fileCount, totalBytes };
}

function walkFiles(dir, baseDir = dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, baseDir, out);
    } else {
      out.push({
        full,
        rel: path.relative(baseDir, full).replace(/\\/g, '/')
      });
    }
  }
  return out;
}

function parseManifest(lessonDir, files) {
  const manifestFile = files.find((f) => path.basename(f.rel).toLowerCase() === 'imsmanifest.xml');
  if (!manifestFile) return null;

  const manifestDirRel = path.dirname(manifestFile.rel) === '.' ? '' : path.dirname(manifestFile.rel) + '/';
  const rawXml = fs.readFileSync(manifestFile.full, 'utf8');
  const parsed = xmlParser.parse(rawXml);
  const manifest = parsed.manifest || {};

  // SCORM version detection
  const schemaVersion = String(manifest?.metadata?.schemaversion || '');
  let scormVersion = 'SCORM 1.2';
  if (/2004|CAM\s*1\.3/i.test(schemaVersion) || /adlcp_v1p3/i.test(rawXml)) {
    scormVersion = 'SCORM 2004';
  }

  // Title extraction
  const orgs = toArray(manifest?.organizations?.organization);
  const primaryOrg = orgs[0];
  const firstItem = toArray(primaryOrg?.item)[0];
  let title =
    (typeof primaryOrg?.title === 'string' ? primaryOrg.title : primaryOrg?.title?.['#text']) ||
    (typeof firstItem?.title === 'string' ? firstItem.title : firstItem?.title?.['#text']) ||
    null;

  // Launch href extraction
  const resources = toArray(manifest?.resources?.resource);
  const identifierRef = firstItem?.['@_identifierref'];
  const targetResource =
    resources.find((r) => r['@_identifier'] === identifierRef && r['@_href']) ||
    resources.find((r) => /sco/i.test(String(r['@_scormType'] || r['@_scormtype'] || '')) && r['@_href']) ||
    resources.find((r) => r['@_href']);

  const href = targetResource?.['@_href'] ? manifestDirRel + targetResource['@_href'].replace(/^\/+/, '') : null;

  return { title, scormVersion, href };
}

function findFallbackLaunch(files) {
  const preferred = ['index_lms.html', 'index.html', 'story.html', 'launch.html', 'scormdriver/indexapi.html'];
  for (const candidate of preferred) {
    const match = files.find((f) => f.rel.toLowerCase().endsWith(candidate));
    if (match) return match.rel;
  }
  const anyHtml = files.find((f) => /\.html?$/i.test(f.rel));
  return anyHtml ? anyHtml.rel : null;
}

function detectLibraries(files) {
  const detected = new Set();
  for (const file of files) {
    const ext = path.extname(file.rel).toLowerCase();
    // Fast filename match
    for (const sig of LIB_SIGNATURES) {
      if (sig.regex.test(file.rel)) detected.add(sig.name);
    }
    // Lightweight content scan for HTML/JS files up to 250KB
    if (['.html', '.htm', '.js', '.mjs'].includes(ext)) {
      const stat = fs.statSync(file.full);
      if (stat.size <= 250 * 1024) {
        const text = fs.readFileSync(file.full, 'utf8');
        for (const sig of LIB_SIGNATURES) {
          if (sig.regex.test(text)) detected.add(sig.name);
        }
      }
    }
  }
  return Array.from(detected);
}

function createBuiltInDemo() {
  const demoSlug = 'demo-interactive-scorm';
  const demoDir = path.join(SCORM_OUT_DIR, demoSlug);
  fs.mkdirSync(demoDir, { recursive: true });

  const demoManifest = `<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="demo_pkg" version="1.0" xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2" xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2">
  <metadata><schema>ADL SCORM</schema><schemaversion>1.2</schemaversion></metadata>
  <organizations default="org1">
    <organization identifier="org1">
      <title>Demo: Kinetic Energy & SCORM Telemetry Lab</title>
      <item identifier="item1" identifierref="res1"><title>Interactive Physics Check</title></item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="res1" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>`;

  const demoHtml = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width,initial-scale=1.0" />
<title>Demo SCORM Lesson</title>
<style>
  body { margin:0; font-family: system-ui, sans-serif; background:#0b1220; color:#e2e8f0; display:grid; place-items:center; min-height:100vh; padding:24px; box-sizing:border-box; }
  .box { max-width:580px; width:100%; background:#111a2e; border:1px solid #263450; border-radius:16px; padding:28px; box-shadow:0 20px 50px rgba(0,0,0,.4); }
  h1 { margin:0 0 8px; font-size:1.35rem; color:#38bdf8; }
  p { color:#94a3b8; line-height:1.55; font-size:.95rem; }
  .opts { display:grid; gap:10px; margin:20px 0; }
  button { background:#1e293b; color:#f8fafc; border:1px solid #334155; padding:12px 16px; border-radius:10px; cursor:pointer; text-align:left; font-size:.95rem; transition:.15s; }
  button:hover { border-color:#38bdf8; background:#1e3a5f; }
  .status { font-family:monospace; font-size:.82rem; color:#34d399; margin-top:14px; min-height:1.2em; }
  .bar { height:8px; background:#1e293b; border-radius:99px; overflow:hidden; margin-top:14px; }
  .fill { height:100%; width:0%; background:linear-gradient(90deg,#38bdf8,#818cf8); transition:width .35s; }
</style>
</head>
<body>
  <div class="box">
    <h1>Built-In SCORM 1.2 Demo Package</h1>
    <p>Drop your real SCORM <code>.zip</code> files into <code>scorm-zips/</code> to replace this placeholder. Open the <strong>LMS Inspector</strong> drawer on the right to watch live SCORM API calls as you answer below.</p>
    <p><strong>Question:</strong> Which JavaScript API object does a SCORM 1.2 package search for in its parent window?</p>
    <div class="opts">
      <button onclick="answer(100, true)">A. window.API (LMSInitialize, LMSSetValue, LMSCommit)</button>
      <button onclick="answer(40, false)">B. window.xAPI_LRS</button>
      <button onclick="answer(20, false)">C. window.LMS_v9</button>
    </div>
    <div class="bar"><div class="fill" id="fill"></div></div>
    <div class="status" id="msg">Waiting for learner interaction...</div>
  </div>
<script>
  const api = window.parent?.API;
  if (api) {
    api.LMSInitialize("");
    api.LMSSetValue("cmi.core.lesson_status", "incomplete");
    api.LMSSetValue("cmi.core.lesson_location", "slide_1");
    api.LMSSetValue("cmi.suspend_data", JSON.stringify({ visited: [1], demo: true }));
    api.LMSCommit("");
  }
  function answer(score, correct) {
    document.getElementById("fill").style.width = score + "%";
    document.getElementById("msg").textContent = correct
      ? "Correct! Reported score 100 & status 'passed' to parent SCORM API."
      : "Recorded attempt (" + score + "%). Try option A to trigger 'passed'!";
    if (api) {
      api.LMSSetValue("cmi.core.score.min", "0");
      api.LMSSetValue("cmi.core.score.max", "100");
      api.LMSSetValue("cmi.core.score.raw", String(score));
      api.LMSSetValue("cmi.core.lesson_status", correct ? "passed" : "incomplete");
      api.LMSSetValue("cmi.core.lesson_location", correct ? "slide_complete" : "slide_1_retry");
      api.LMSSetValue("cmi.suspend_data", JSON.stringify({ visited: [1, 2], lastScore: score, passed: correct }));
      api.LMSCommit("");
    }
  }
  window.addEventListener("beforeunload", () => { if (api) api.LMSFinish(""); });
</script>
</body>
</html>`;

  fs.writeFileSync(path.join(demoDir, 'imsmanifest.xml'), demoManifest);
  fs.writeFileSync(path.join(demoDir, 'index.html'), demoHtml);

  return [
    {
      slug: demoSlug,
      title: 'Demo: Kinetic Energy & SCORM Telemetry Lab',
      description:
        'Built-in sample SCORM 1.2 package demonstrating live parent-window LMS API communication. Place your .zip files into scorm-zips/ and rebuild to auto-replace.',
      scormVersion: 'SCORM 1.2',
      launchUrl: `/scorm/${demoSlug}/index.html`,
      thumbnailUrl: null,
      tags: ['SCORM 1.2', 'Three.js', 'Matter.js', 'GSAP', 'Chart.js'],
      duration: '2 min',
      role: 'Sample Package',
      fileCount: 2,
      sizeKB: 4,
      isDemo: true
    }
  ];
}

function main() {
  fs.mkdirSync(ZIPS_DIR, { recursive: true });
  fs.mkdirSync(PUBLIC_DIR, { recursive: true });

  // Clean previous unzipped packages so removed zips disappear cleanly
  fs.rmSync(SCORM_OUT_DIR, { recursive: true, force: true });
  fs.mkdirSync(SCORM_OUT_DIR, { recursive: true });

  const zipFiles = fs
    .readdirSync(ZIPS_DIR)
    .filter((f) => f.toLowerCase().endsWith('.zip'))
    .sort();

  if (zipFiles.length === 0) {
    const demoCatalog = createBuiltInDemo();
    fs.writeFileSync(CATALOG_PATH, JSON.stringify({ generatedAt: new Date().toISOString(), lessons: demoCatalog }, null, 2));
    console.log('[SCORM Ingest] No .zip files found in scorm-zips/. Generated built-in interactive demo lesson.');
    return;
  }

  const lessons = [];

  for (const zipName of zipFiles) {
    const zipPath = path.join(ZIPS_DIR, zipName);
    const baseName = zipName.replace(/\.zip$/i, '');
    const slug = slugify(baseName);
    const outDir = path.join(SCORM_OUT_DIR, slug);

    try {
      const { fileCount, totalBytes } = safeExtractZip(zipPath, outDir);
      const files = walkFiles(outDir);
      const manifestInfo = parseManifest(outDir, files);
      const launchRel = manifestInfo?.href || findFallbackLaunch(files);

      if (!launchRel) {
        console.warn(`[SCORM Ingest] Skipping ${zipName}: no launchable HTML file found.`);
        continue;
      }

      // Check optional sidecar metadata: scorm-zips/<name>.meta.json OR inside zip: portfolio.json
      let meta = {};
      const sidecarMetaPath = path.join(ZIPS_DIR, `${baseName}.meta.json`);
      const internalMetaFile = files.find((f) => path.basename(f.rel).toLowerCase() === 'portfolio.json');
      if (internalMetaFile) {
        try { meta = { ...meta, ...JSON.parse(fs.readFileSync(internalMetaFile.full, 'utf8')) }; } catch {}
      }
      if (fs.existsSync(sidecarMetaPath)) {
        try { meta = { ...meta, ...JSON.parse(fs.readFileSync(sidecarMetaPath, 'utf8')) }; } catch {}
      }

      // Check optional thumbnail (sidecar image or inside zip)
      let thumbnailUrl = meta.thumbnailUrl || null;
      if (!thumbnailUrl) {
        for (const ext of ['.png', '.jpg', '.jpeg', '.webp']) {
          const sidecarImg = path.join(ZIPS_DIR, `${baseName}${ext}`);
          if (fs.existsSync(sidecarImg)) {
            const destImg = path.join(outDir, `_portfolio_thumb${ext}`);
            fs.copyFileSync(sidecarImg, destImg);
            thumbnailUrl = `/scorm/${slug}/_portfolio_thumb${ext}`;
            break;
          }
        }
      }
      if (!thumbnailUrl) {
        const innerThumb = files.find((f) => /^(thumb|thumbnail|poster|preview)\.(png|jpe?g|webp)$/i.test(path.basename(f.rel)));
        if (innerThumb) thumbnailUrl = `/scorm/${slug}/${innerThumb.rel}`;
      }

      const detectedLibs = detectLibraries(files);
      const scormVersion = meta.scormVersion || manifestInfo?.scormVersion || 'SCORM 1.2';
      const tags = Array.isArray(meta.tags) && meta.tags.length
        ? meta.tags
        : Array.from(new Set([scormVersion, ...detectedLibs]));

      const prettyTitle =
        meta.title ||
        manifestInfo?.title ||
        baseName.replace(/[-_]+/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

      lessons.push({
        slug,
        title: prettyTitle,
        description:
          meta.description ||
          `Interactive ${scormVersion} learning module packaged for LMS delivery${detectedLibs.length ? ` featuring ${detectedLibs.join(', ')}` : ''}.`,
        scormVersion,
        launchUrl: `/scorm/${slug}/${launchRel}`,
        thumbnailUrl,
        tags,
        duration: meta.duration || 'Interactive',
        role: meta.role || 'Design & Development',
        fileCount,
        sizeKB: Math.max(1, Math.round(totalBytes / 1024)),
        isDemo: false
      });

      console.log(`[SCORM Ingest] Integrated "${prettyTitle}" (${scormVersion}) -> /scorm/${slug}/${launchRel}`);
    } catch (err) {
      console.error(`[SCORM Ingest] Failed to process ${zipName}:`, err.message);
    }
  }

  fs.writeFileSync(
    CATALOG_PATH,
    JSON.stringify({ generatedAt: new Date().toISOString(), lessons }, null, 2)
  );
  console.log(`[SCORM Ingest] Catalog written with ${lessons.length} package(s).`);
}

main();
