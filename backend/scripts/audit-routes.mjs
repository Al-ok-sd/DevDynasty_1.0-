// Static audit of the API surface (no packages, no database needed). Run: npm run audit:routes
//  - builds the full route table from src/routes/*.js
//  - verifies every handler / validator / middleware referenced by a route is imported AND exported
//  - warns when a "/:param" route would shadow a more specific route defined after it
//  - verifies every route is documented in API_DOCUMENTATION.md (and nothing documented is missing)
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(path.join(root, relative), 'utf8');
const problems = [];
const warnings = [];

const exportsName = (source, name) =>
  new RegExp(`export\\s+(?:async\\s+)?(?:const|let|var|function|class)\\s+${name}\\b|export\\s*\\{[^}]*\\b${name}\\b[^}]*\\}`).test(source) ||
  (name === 'default' && /export\s+default\b/.test(source));

// ---- parse imports of a file: { localName: { from, kind, importedName } } ----
const parseImports = (source, file) => {
  const map = new Map();
  for (const m of source.matchAll(/import\s+([^;]+?)\s+from\s+'([^']+)';/g)) {
    const [, clause, spec] = m;
    const target = spec.startsWith('.') ? path.normalize(path.join(path.dirname(file), spec)) : null;
    const namespace = clause.match(/\*\s+as\s+(\w+)/);
    if (namespace) map.set(namespace[1], { target, kind: 'namespace' });
    const named = clause.match(/\{([^}]*)\}/);
    if (named) {
      for (const part of named[1].split(',').map((s) => s.trim()).filter(Boolean)) {
        const [imported, local = imported] = part.split(/\s+as\s+/).map((s) => s.trim());
        map.set(local, { target, kind: 'named', importedName: imported });
      }
    }
    const def = clause.replace(/\{[^}]*\}/, '').replace(/\*\s+as\s+\w+/, '').replace(/,/g, '').trim();
    if (def) map.set(def, { target, kind: 'default' });
  }
  return map;
};

// ---- mounts ----
const indexFile = 'src/routes/index.js';
const indexSource = read(indexFile);
const indexImports = parseImports(indexSource, indexFile);
const mounts = [...indexSource.matchAll(/router\.use\('([^']+)',\s*(\w+)\)/g)].map((m) => ({
  prefix: m[1],
  file: indexImports.get(m[2])?.target,
}));

const routes = [];
for (const { prefix, file } of mounts) {
  if (!file || !existsSync(path.join(root, file))) {
    problems.push(`Mount "${prefix}" points to a missing file`);
    continue;
  }
  const source = read(file);
  const imports = parseImports(source, file);

  const globalMiddleware = [...source.matchAll(/router\.use\(([^)]*)\)/g)].flatMap((m) => m[1].split(',').map((s) => s.trim()).filter(Boolean));

  const fileRoutes = [];
  for (const m of source.matchAll(/router\.(get|post|put|patch|delete)\(\s*'([^']*)'\s*,([\s\S]*?)\);/g)) {
    const [, method, routePath, rawArgs] = m;
    const args = rawArgs.split(',').map((s) => s.trim()).filter(Boolean);
    const fullPath = `/api${prefix}${routePath === '/' ? '' : routePath}`;

    // every argument must be an imported function/array (or controller.fn on an imported namespace)
    for (const arg of args) {
      const dotted = arg.match(/^(\w+)\.(\w+)$/);
      if (dotted) {
        const ns = imports.get(dotted[1]);
        if (!ns || ns.kind !== 'namespace' || !ns.target) {
          problems.push(`${method.toUpperCase()} ${fullPath}: "${arg}" - "${dotted[1]}" is not an imported namespace`);
        } else if (!existsSync(path.join(root, ns.target)) || !exportsName(read(ns.target), dotted[2])) {
          problems.push(`${method.toUpperCase()} ${fullPath}: handler "${arg}" is not exported by ${ns.target}`);
        }
      } else {
        const imp = imports.get(arg);
        if (!imp) {
          problems.push(`${method.toUpperCase()} ${fullPath}: "${arg}" is not imported in ${file}`);
        } else if (imp.target) {
          const targetSource = existsSync(path.join(root, imp.target)) ? read(imp.target) : null;
          const wanted = imp.kind === 'default' ? 'default' : imp.importedName;
          if (!targetSource || !exportsName(targetSource, wanted)) {
            problems.push(`${method.toUpperCase()} ${fullPath}: "${arg}" is not exported by ${imp.target}`);
          }
        }
      }
    }

    const names = [...globalMiddleware, ...args];
    const auth = names.includes('authenticate') ? 'required' : names.includes('optionalAuth') ? 'optional' : 'public';
    const admin = names.includes('requireAdmin');
    const handler = args.at(-1);
    fileRoutes.push({ method: method.toUpperCase(), path: fullPath, auth, admin, handler, file });
  }

  // shadowing: an earlier "/:id" route must not swallow a later literal route
  for (let i = 0; i < fileRoutes.length; i += 1) {
    for (let j = i + 1; j < fileRoutes.length; j += 1) {
      const a = fileRoutes[i];
      const b = fileRoutes[j];
      if (a.method !== b.method) continue;
      const sa = a.path.split('/');
      const sb = b.path.split('/');
      if (sa.length !== sb.length) continue;
      const shadows = sa.every((seg, k) => seg === sb[k] || seg.startsWith(':')) && sa.some((seg, k) => seg.startsWith(':') && !sb[k].startsWith(':'));
      if (shadows) warnings.push(`${a.method} ${a.path} is declared before ${b.path} and would shadow it`);
    }
  }
  routes.push(...fileRoutes);
}

// ---- duplicates ----
const seen = new Set();
for (const r of routes) {
  const key = `${r.method} ${r.path}`;
  if (seen.has(key)) problems.push(`Duplicate route ${key}`);
  seen.add(key);
}
// the health route is mounted like every other router, so it is parsed above; make sure it is mounted
if (!mounts.some((m) => m.prefix === '/health')) problems.push('/health is not mounted');

// ---- documentation cross-check ----
const docsPath = 'API_DOCUMENTATION.md';
if (!existsSync(path.join(root, docsPath))) {
  problems.push(`${docsPath} does not exist`);
} else {
  const documented = new Set([...read(docsPath).matchAll(/^###\s+(GET|POST|PUT|PATCH|DELETE)\s+(\S+)/gm)].map((m) => `${m[1]} ${m[2]}`));
  for (const r of routes) if (!documented.has(`${r.method} ${r.path}`)) problems.push(`Not documented: ${r.method} ${r.path}`);
  for (const key of documented) if (!seen.has(key)) problems.push(`Documented but no such route: ${key}`);
}

// ---- report ----
const pad = (s, n) => String(s).padEnd(n);
console.log(`${pad('METHOD', 7)} ${pad('PATH', 46)} ${pad('AUTH', 9)} ${pad('ADMIN', 6)} HANDLER`);
for (const r of routes) console.log(`${pad(r.method, 7)} ${pad(r.path, 46)} ${pad(r.auth, 9)} ${pad(r.admin ? 'yes' : '-', 6)} ${r.handler}`);
console.log(`\n${routes.length} routes.`);
for (const w of warnings) console.log(`WARNING: ${w}`);
for (const p of problems) console.log(`PROBLEM: ${p}`);
console.log(problems.length === 0 ? 'Route audit passed.' : `Route audit FAILED (${problems.length} problem(s)).`);
process.exit(problems.length === 0 ? 0 : 1);
