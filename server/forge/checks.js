// Static checks for a generated game. Cheap, instant, and catches most "it doesn't even load" bugs
// before anyone spends a minute playtesting: syntax errors, missing files, imports of names the
// other module never exports, and anything that reaches for the network.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const stripComments = (s) =>
  s.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');

export function walk(dir, base = dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) walk(abs, base, out);
    else out.push(path.relative(base, abs).split(path.sep).join('/'));
  }
  return out;
}

function syntaxProblem(rel, src) {
  const tmp = path.join(os.tmpdir(), `forge-check-${process.pid}-${Math.random().toString(36).slice(2)}.mjs`);
  try {
    fs.writeFileSync(tmp, src);
    const r = spawnSync(process.execPath, ['--check', tmp], { encoding: 'utf8', timeout: 15000 });
    if (r.status === 0) return null;
    const err = r.stderr || '';
    const line = (err.match(/\.mjs:(\d+)/) || [])[1];
    const msg = (err.match(/^(\w*Error: .*)$/m) || [])[1] || err.trim().split('\n').pop();
    return `${msg}${line ? ` (line ${line})` : ''}`;
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

function exportsOf(src) {
  const names = new Set();
  let wildcard = false;
  let hasDefault = /export\s+default\b/.test(src);
  for (const m of src.matchAll(/export\s+(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/g)) names.add(m[1]);
  for (const m of src.matchAll(/export\s*\{([^}]*)\}/g)) {
    for (const part of m[1].split(',')) {
      const bits = part.trim().split(/\s+as\s+/);
      const name = (bits[1] || bits[0] || '').trim();
      if (!name) continue;
      if (name === 'default') hasDefault = true;
      else names.add(name);
    }
  }
  if (/export\s*\*\s*from/.test(src)) wildcard = true;
  return { names, hasDefault, wildcard };
}

function importsOf(src) {
  const out = [];
  const clean = stripComments(src);
  for (const m of clean.matchAll(/import\s+([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
    const clause = m[1];
    const named = [];
    const brace = clause.match(/\{([^}]*)\}/);
    if (brace) {
      for (const part of brace[1].split(',')) {
        const n = part.trim().split(/\s+as\s+/)[0].trim();
        if (n) named.push(n);
      }
    }
    const head = clause.replace(/\{[^}]*\}/, '').replace(/\*\s*as\s+[\w$]+/, '').replace(/,/g, '').trim();
    out.push({ from: m[2], named, def: /^[A-Za-z_$][\w$]*$/.test(head) });
  }
  for (const m of clean.matchAll(/import\s*['"]([^'"]+)['"]/g)) out.push({ from: m[1], named: [], def: false });
  return out;
}

/**
 * Check every .js file in a staged game folder.
 * Returns { ok, problems: [{ file, message }], warnings: [...], files: { path: { lines, exports } } }
 */
export function checkProject(dir) {
  const problems = [];
  const warnings = [];
  const files = {};
  const all = walk(dir);
  const js = all.filter((f) => /\.m?js$/.test(f));

  if (!all.includes('main.js')) problems.push({ file: 'main.js', message: 'The entry file main.js does not exist.' });

  const sources = {};
  const exp = {};
  for (const f of js) {
    const src = fs.readFileSync(path.join(dir, f), 'utf8');
    sources[f] = src;
    exp[f] = exportsOf(src);
    files[f] = { lines: src.split('\n').length, exports: [...exp[f].names, ...(exp[f].hasDefault ? ['default'] : [])] };
    const syn = syntaxProblem(f, src);
    if (syn) problems.push({ file: f, message: `Syntax error: ${syn}` });
    if (/\b(TODO|FIXME)\b|rest of (the )?(code|file)|implementation (goes )?here/i.test(src)) {
      warnings.push({ file: f, message: 'Contains a TODO or placeholder comment.' });
    }
    if (/\bhttps?:\/\/(?!www\.w3\.org)/.test(stripComments(src))) {
      warnings.push({ file: f, message: 'Mentions an external URL. Games must not load anything from the network.' });
    }
    if (files[f].lines < 6) warnings.push({ file: f, message: 'File is almost empty.' });
  }

  for (const f of js) {
    for (const imp of importsOf(sources[f])) {
      if (!imp.from.startsWith('.')) {
        problems.push({ file: f, message: `Imports "${imp.from}". Only relative imports of files in this project are allowed.` });
        continue;
      }
      const target = path.posix.normalize(path.posix.join(path.posix.dirname(f), imp.from));
      if (!sources[target]) {
        problems.push({ file: f, message: `Imports "${imp.from}" but ${target} does not exist.` });
        continue;
      }
      const ex = exp[target];
      if (ex.wildcard) continue;
      for (const name of imp.named) {
        if (!ex.names.has(name)) problems.push({ file: f, message: `Imports { ${name} } from ${target}, which does not export it.` });
      }
      if (imp.def && !ex.hasDefault) problems.push({ file: f, message: `Imports the default export of ${target}, which has none.` });
    }
  }

  return { ok: problems.length === 0, problems, warnings, files };
}
