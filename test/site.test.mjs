import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import test from 'node:test';
import {
  DATA_FILE,
  INDEX_FILE,
  PORTFOLIO_REPOS,
  ROOT_DIR,
  applyBadgesToHtml,
  compareVersions,
  parseVersion,
  resolveProjectBadge,
} from '../scripts/sync-releases.mjs';

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');

test('public/index.html has valid core markup, metadata, and existing local assets', async () => {
  const html = await readFile(INDEX_FILE, 'utf8');

  assert.match(html, /^<!DOCTYPE html>/i, 'Missing HTML5 doctype');
  assert.match(html, /<html lang="en">/, 'Missing <html lang="en">');
  assert.match(html, /<meta charset="UTF-8"\s*\/>/, 'Missing UTF-8 charset');
  assert.match(html, /<meta name="viewport"/, 'Missing viewport meta');
  assert.match(html, /<link rel="canonical" href="https:\/\/maybalco\.com\/"\s*\/>/);

  // Meta description & OG/Twitter metadata
  const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"\s*\/>/s);
  assert.ok(descMatch, 'Missing <meta name="description">');
  const description = descMatch[1].trim();
  assert.ok(
    description.length >= 80 && description.length <= 180,
    `Meta description should be crisp (80-180 chars), got ${description.length}`,
  );
  assert.match(description, /Dominos/, 'Meta description should mention Dominos');
  assert.match(description, /Slop Check/, 'Meta description should mention Slop Check');
  assert.match(description, /Possum Print/, 'Meta description should mention Possum Print');

  for (const prop of [
    'og:site_name',
    'og:title',
    'og:description',
    'og:type',
    'og:url',
    'og:image',
    'og:image:alt',
  ]) {
    assert.match(
      html,
      new RegExp(`<meta\\s+property="${prop}"\\s+content="[^"]+"`, 's'),
      `Missing ${prop} metadata`,
    );
  }
  assert.match(html, /<meta name="twitter:card" content="summary_large_image"\s*\/>/);

  // Balanced structural elements
  for (const tag of ['head', 'body', 'main', 'header', 'section', 'article', 'footer']) {
    const opens = (html.match(new RegExp(`<${tag}\\b`, 'g')) || []).length;
    const closes = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    assert.equal(opens, closes, `Unbalanced <${tag}> tags (${opens} open vs ${closes} close)`);
  }

  // No duplicate id attributes
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(new Set(ids).size, ids.length, `Duplicate element IDs found: ${ids.join(', ')}`);

  // Every <img> has a non-empty alt attribute and local relative assets exist inside public/
  const imgTags = [...html.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  assert.ok(imgTags.length >= 10, 'Expected portfolio project images in public/index.html');
  for (const imgTag of imgTags) {
    const altMatch = imgTag.match(/\balt="([^"]*)"/);
    assert.ok(altMatch && altMatch[1].trim().length > 0, `Image missing non-empty alt: ${imgTag}`);

    const srcMatch = imgTag.match(/\bsrc="(\.\/[^"]+)"/);
    if (srcMatch) {
      const assetPath = path.join(PUBLIC_DIR, srcMatch[1]);
      assert.ok(existsSync(assetPath), `Referenced local image does not exist: ${srcMatch[1]}`);
    }
  }

  // Every target="_blank" link has rel="noopener noreferrer"
  const blankLinks = [...html.matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)].map((m) => m[0]);
  assert.ok(blankLinks.length >= 15, 'Expected external portfolio links');
  for (const linkTag of blankLinks) {
    assert.match(
      linkTag,
      /\brel="noopener noreferrer"/,
      `External link missing rel="noopener noreferrer": ${linkTag}`,
    );
  }
});

test('public/index.html includes all portfolio project URLs', async () => {
  const html = await readFile(INDEX_FILE, 'utf8');

  const requiredUrls = [
    'https://hafbot.xyz',
    'https://docs.hafbot.xyz',
    'https://github.com/rogersau/hafbot',
    'https://gentlegames.org',
    'https://github.com/rogersau/gentle-games',
    'https://github.com/rogersau/foir',
    'https://github.com/rogersau/MehTools/releases/latest',
    'https://github.com/rogersau/MehTools',
    'https://sleep.maybalco.com',
    'https://github.com/rogersau/sleep-sounds',
    'https://light.maybalco.com',
    'https://github.com/rogersau/littlelight',
    'https://dominos.maybalco.com',
    'https://github.com/rogersau/dominos',
    'https://slop.maybalco.com',
    'https://github.com/rogersau/image-provenance',
    'https://sticker.maybalco.com',
    'https://github.com/rogersau/possum-print',
    'https://github.com/rogersau/possum-print/releases/latest',
    'https://www.linkedin.com/in/jamesrogersau',
    'https://github.com/rogersau',
  ];

  for (const url of requiredUrls) {
    assert.ok(html.includes(`href="${url}"`), `Missing expected project URL: ${url}`);
  }
});

test('release badges for all 8 shipped projects are present and synced with data/releases.json', async () => {
  const html = await readFile(INDEX_FILE, 'utf8');
  const snapshot = JSON.parse(await readFile(DATA_FILE, 'utf8'));

  assert.ok(snapshot.generatedAt, 'data/releases.json missing generatedAt timestamp');
  assert.equal(Object.keys(snapshot.projects).length, PORTFOLIO_REPOS.length);

  for (const repo of PORTFOLIO_REPOS) {
    const entry = snapshot.projects[repo.id];
    assert.ok(entry, `Missing release entry for ${repo.id}`);
    assert.ok(entry.label && entry.label.trim().length > 0, `Empty badge label for ${repo.id}`);
    assert.match(entry.href, /^https:\/\//, `Badge href must be https for ${repo.id}`);
    assert.ok(
      html.includes(`data-release-badge="${repo.id}"`),
      `Missing data-release-badge="${repo.id}" in public/index.html`,
    );
  }

  // Exact sync check (no drift between data/releases.json and public/index.html)
  assert.equal(applyBadgesToHtml(html, snapshot.projects), html);
});

test('sync-releases resolution logic handles releases, manifest versions, and untagged live fallbacks', () => {
  assert.deepEqual(parseVersion('v1.5.0'), { major: 1, minor: 5, patch: 0, normalized: 'v1.5.0' });
  assert.equal(parseVersion('0.0.0'), null);
  assert.ok(compareVersions('v1.1.15', 'v1.1.14') > 0);
  assert.ok(compareVersions('1.1.0', 'v1.0') > 0);

  const formal = resolveProjectBadge(
    { id: 'hafbot', name: 'HAF Bot', owner: 'rogersau', repo: 'hafbot', liveUrl: 'https://hafbot.xyz' },
    {
      releaseTag: 'v1.1.15',
      releaseUrl: 'https://github.com/rogersau/hafbot/releases/tag/v1.1.15',
      releasePublishedAt: '2026-12-22T06:09:13Z',
      manifestVersion: '1.1.15',
    },
  );
  assert.equal(formal.kind, 'release');
  assert.equal(formal.label, 'v1.1.15');
  assert.equal(formal.href, 'https://github.com/rogersau/hafbot/releases/tag/v1.1.15');

  const aheadManifest = resolveProjectBadge(
    {
      id: 'littlelight',
      name: 'Little Light',
      owner: 'rogersau',
      repo: 'littlelight',
      liveUrl: 'https://light.maybalco.com',
    },
    {
      defaultBranch: 'main',
      releaseTag: 'v1.0',
      manifestVersion: '1.1.0',
      commitDate: '2026-12-22T06:00:00Z',
    },
  );
  assert.equal(aheadManifest.kind, 'version');
  assert.equal(aheadManifest.label, 'v1.1.0');
  assert.equal(aheadManifest.source, 'package-manifest');

  const untaggedLive = resolveProjectBadge(
    {
      id: 'image-provenance',
      name: 'Slop Check',
      owner: 'rogersau',
      repo: 'image-provenance',
      liveUrl: 'https://slop.maybalco.com',
      fallbackLabel: 'Live',
    },
    {
      defaultBranch: 'master',
      manifestVersion: '0.0.0',
      commitSha: 'ab5e0d6123456',
      commitDate: '2026-12-22T05:31:35Z',
    },
  );
  assert.equal(untaggedLive.kind, 'live');
  assert.equal(untaggedLive.label, 'Live');
  assert.equal(untaggedLive.href, 'https://slop.maybalco.com');
  assert.match(untaggedLive.title, /ab5e0d6/);
});

test('repository hygiene: concepts archived outside public/, wrangler deploys public/, zero local /home/ paths', async () => {
  assert.ok(!existsSync(path.join(PUBLIC_DIR, 'concepts')), 'concepts/ must not be inside public/');
  assert.ok(!existsSync(path.join(ROOT_DIR, 'concepts')), 'concepts/ should be archived under archive/concepts/');
  assert.ok(existsSync(path.join(ROOT_DIR, 'archive', 'concepts')), 'archive/concepts/ must preserve design concepts');

  const wrangler = JSON.parse(await readFile(path.join(ROOT_DIR, 'wrangler.jsonc'), 'utf8'));
  assert.equal(wrangler.assets?.directory, './public');

  // Verify no local /home/ filesystem paths exist in tracked text files
  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    const files = [];
    for (const entry of entries) {
      if (['.git', '.wrangler', 'node_modules'].includes(entry.name)) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        files.push(...(await walk(full)));
      } else if (/\.(html|css|js|mjs|json|jsonc|md|yml|yaml|svg)$/.test(entry.name)) {
        files.push(full);
      }
    }
    return files;
  }

  const localHomePathPattern = /\/(?:home|Users)\/[A-Za-z0-9._-]+\//;
  for (const file of await walk(ROOT_DIR)) {
    const text = await readFile(file, 'utf8');
    assert.ok(
      !localHomePathPattern.test(text),
      `Hardcoded local home path found in ${path.relative(ROOT_DIR, file)}`,
    );
  }
});
