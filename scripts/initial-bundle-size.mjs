import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const dist = resolve('dist');
const html = readFileSync(resolve(dist, 'index.html'), 'utf8');
const entries = new Set();

for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const attribute = name => tag.match(new RegExp(`\\s${name}=["']([^"']+)["']`, 'i'))?.[1];
    const reference = attribute('type') === 'module' ? attribute('src')
        : attribute('rel') === 'modulepreload' ? attribute('href') : undefined;
    if (!reference || /^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(reference)) continue;
    const file = resolve(dist, reference.replace(/^\/+/, '').split(/[?#]/, 1)[0]);
    if (!file.startsWith(dist + sep)) throw new Error(`Asset outside dist: ${reference}`);
    entries.add(file);
}

if (entries.size === 0) throw new Error('No initial JavaScript assets found in dist/index.html.');

const total = [...entries].reduce((bytes, file) => bytes + gzipSync(readFileSync(file)).byteLength, 0);
console.log(`Initial JavaScript: ${(total / 1000).toFixed(2)} kB gzip (${entries.size} files)`);
const budget = process.argv[2];
if (budget !== undefined) {
    const limit = Number(budget);
    if (!Number.isFinite(limit) || limit <= 0) throw new Error('Enter a positive budget in kB.');
    if (total > limit * 1000) {
        console.error(`Initial JavaScript exceeds the ${limit} kB gzip budget.`);
        process.exitCode = 1;
    }
}
