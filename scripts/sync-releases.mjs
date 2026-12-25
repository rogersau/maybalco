#!/usr/bin/env node

import { execFileSync } from 'node:child_process';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = path.resolve(__dirname, '..');
export const DATA_FILE = path.join(ROOT_DIR, 'data', 'releases.json');
export const INDEX_FILE = path.join(ROOT_DIR, 'public', 'index.html');

export const PORTFOLIO_REPOS = [
  {
    id: 'hafbot',
    name: 'HAF Bot',
    owner: 'rogersau',
    repo: 'hafbot',
    liveUrl: 'https://hafbot.xyz',
    fallbackLabel: 'Live',
  },
  {
    id: 'gentle-games',
    name: 'Gentle Games',
    owner: 'rogersau',
    repo: 'gentle-games',
    liveUrl: 'https://gentlegames.org',
    fallbackLabel: 'Live',
  },
  {
    id: 'mehtools',
    name: 'Meh Tools',
    owner: 'rogersau',
    repo: 'MehTools',
    liveUrl: 'https://github.com/rogersau/MehTools/releases/latest',
    fallbackLabel: 'Live',
  },
  {
    id: 'sleep-sounds',
    name: 'Sleep Sounds',
    owner: 'rogersau',
    repo: 'sleep-sounds',
    liveUrl: 'https://sleep.maybalco.com',
    fallbackLabel: 'Live',
  },
  {
    id: 'littlelight',
    name: 'Little Light',
    owner: 'rogersau',
    repo: 'littlelight',
    liveUrl: 'https://light.maybalco.com',
    fallbackLabel: 'Live',
  },
  {
    id: 'dominos',
    name: 'Dominos',
    owner: 'rogersau',
    repo: 'dominos',
    liveUrl: 'https://dominos.maybalco.com',
    fallbackLabel: 'Live',
  },
  {
    id: 'image-provenance',
    name: 'Slop Check',
    owner: 'rogersau',
    repo: 'image-provenance',
    liveUrl: 'https://slop.maybalco.com',
    fallbackLabel: 'Live',
  },
  {
    id: 'possum-print',
    name: 'Possum Print',
    owner: 'rogersau',
    repo: 'possum-print',
    liveUrl: 'https://sticker.maybalco.com',
    fallbackLabel: 'Live',
  },
];

/**
 * Parse a semantic-like version string (e.g. "v1.2.3", "1.0", "v1.1.15") into numeric parts.
 * Returns null if not a valid numeric version or if all parts are zero ("0.0.0").
 */
export function parseVersion(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim().replace(/^v/i, '');
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:[-+].*)?$/.exec(trimmed);
  if (!match) return null;
  const parts = [
    Number.parseInt(match[1], 10),
    Number.parseInt(match[2] ?? '0', 10),
    Number.parseInt(match[3] ?? '0', 10),
  ];
  if (parts.every((n) => n === 0)) return null;
  return {
    major: parts[0],
    minor: parts[1],
    patch: parts[2],
    normalized: `v${trimmed}`,
  };
}

/**
 * Compare two parsed or raw versions. Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareVersions(aRaw, bRaw) {
  const a = typeof aRaw === 'string' ? parseVersion(aRaw) : aRaw;
  const b = typeof bRaw === 'string' ? parseVersion(bRaw) : bRaw;
  if (!a && !b) return 0;
  if (a && !b) return 1;
  if (!a && b) return -1;
  if (a.major !== b.major) return a.major - b.major;
  if (a.minor !== b.minor) return a.minor - b.minor;
  return a.patch - b.patch;
}

/**
 * Resolve the display badge entry for a project from GitHub release, tag, manifest, and commit inputs.
 */
export function resolveProjectBadge(project, signals) {
  const repoUrl = `https://github.com/${project.owner}/${project.repo}`;
  const releaseParsed = parseVersion(signals.releaseTag);
  const tagParsed = parseVersion(signals.latestTag);
  const manifestParsed = parseVersion(signals.manifestVersion);

  const shortSha = signals.commitSha ? String(signals.commitSha).slice(0, 7) : null;
  const commitDate = signals.commitDate ? String(signals.commitDate).slice(0, 10) : null;

  // 1. Formal published GitHub Release (when present and not behind manifest version on default branch)
  if (releaseParsed && (!manifestParsed || compareVersions(releaseParsed, manifestParsed) >= 0)) {
    const label = releaseParsed.normalized;
    const publishedDate = signals.releasePublishedAt
      ? String(signals.releasePublishedAt).slice(0, 10)
      : null;
    const title = publishedDate
      ? `${project.name} ${label} — GitHub release (${publishedDate})`
      : `${project.name} ${label} — GitHub release`;
    return {
      id: project.id,
      name: project.name,
      repo: `${project.owner}/${project.repo}`,
      kind: 'release',
      label,
      href: signals.releaseUrl || `${repoUrl}/releases/tag/${signals.releaseTag}`,
      title,
      publishedAt: signals.releasePublishedAt || null,
      source: 'github-release',
    };
  }

  // 2. Git tag when no formal release exists and tag is >= manifest version
  if (tagParsed && (!manifestParsed || compareVersions(tagParsed, manifestParsed) >= 0)) {
    const label = tagParsed.normalized;
    return {
      id: project.id,
      name: project.name,
      repo: `${project.owner}/${project.repo}`,
      kind: 'tag',
      label,
      href: `${repoUrl}/releases/tag/${signals.latestTag}`,
      title: `${project.name} ${label} — GitHub tag`,
      publishedAt: commitDate,
      source: 'github-tag',
    };
  }

  // 3. Manifest version on default branch (graceful fallback when untagged or ahead of an older release)
  if (manifestParsed) {
    const label = manifestParsed.normalized;
    const branch = signals.defaultBranch || 'main';
    const detail = commitDate ? ` (${commitDate})` : '';
    return {
      id: project.id,
      name: project.name,
      repo: `${project.owner}/${project.repo}`,
      kind: 'version',
      label,
      href: repoUrl,
      title: `${project.name} ${label} on ${branch}${detail}`,
      publishedAt: signals.commitDate || null,
      source: 'package-manifest',
    };
  }

  // 4. Graceful fallback for live web apps without formal GitHub Release tags yet
  const fallbackLabel = project.fallbackLabel || 'Live';
  const commitMeta =
    shortSha && commitDate
      ? ` · latest ${signals.defaultBranch || 'main'} commit ${shortSha} (${commitDate})`
      : '';
  return {
    id: project.id,
    name: project.name,
    repo: `${project.owner}/${project.repo}`,
    kind: 'live',
    label: fallbackLabel,
    href: project.liveUrl || repoUrl,
    title: `${project.name} — live web app${commitMeta}`,
    publishedAt: signals.commitDate || null,
    source: 'live-fallback',
  };
}

export function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function escapeHtmlText(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/**
 * Render the anchor element for a single release badge preserving indentation.
 */
export function renderBadgeAnchor(entry, indent = '') {
  const classes = entry.kind === 'live' ? 'version-pill is-live' : 'version-pill';
  const inner =
    entry.kind === 'live'
      ? `<span class="pill-dot" aria-hidden="true"></span>${escapeHtmlText(entry.label)}`
      : escapeHtmlText(entry.label);
  const innerIndent = `${indent}  `;
  return [
    `${indent}<a`,
    `${innerIndent}class="${classes}"`,
    `${innerIndent}data-release-badge="${escapeHtmlAttr(entry.id)}"`,
    `${innerIndent}data-release-kind="${escapeHtmlAttr(entry.kind)}"`,
    `${innerIndent}href="${escapeHtmlAttr(entry.href)}"`,
    `${innerIndent}target="_blank"`,
    `${innerIndent}rel="noopener noreferrer"`,
    `${innerIndent}title="${escapeHtmlAttr(entry.title)}"`,
    `${indent}>${inner}</a>`,
  ].join('\n');
}

/**
 * Apply all release entries to public/index.html by replacing each data-release-badge anchor.
 */
export function applyBadgesToHtml(html, entriesById) {
  let updated = html;
  for (const [id, entry] of Object.entries(entriesById)) {
    const escapedId = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = new RegExp(
      `([ \\t]*)<a\\b[^>]*\\bdata-release-badge="${escapedId}"[^>]*>[\\s\\S]*?<\\/a>`,
      'g',
    );
    let matches = 0;
    updated = updated.replace(pattern, (_match, indent) => {
      matches += 1;
      return renderBadgeAnchor(entry, indent);
    });
    if (matches !== 1) {
      throw new Error(
        `Expected exactly 1 data-release-badge="${id}" element in public/index.html, found ${matches}`,
      );
    }
  }
  return updated;
}

function resolveGitHubToken() {
  if (process.env.GITHUB_TOKEN) return process.env.GITHUB_TOKEN.trim();
  if (process.env.GH_TOKEN) return process.env.GH_TOKEN.trim();
  try {
    const token = execFileSync('gh', ['auth', 'token'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 3000,
    }).trim();
    return token || null;
  } catch {
    return null;
  }
}

async function githubJson(apiPath, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'maybalco-release-sync',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`https://api.github.com${apiPath}`, { headers });
  if (response.status === 404) {
    return { ok: false, status: 404, data: null };
  }
  if (!response.ok) {
    const remaining = response.headers.get('x-ratelimit-remaining');
    throw new Error(
      `GitHub API ${apiPath} failed with HTTP ${response.status}` +
        (remaining !== null ? ` (ratelimit remaining: ${remaining})` : ''),
    );
  }
  return { ok: true, status: response.status, data: await response.json() };
}

async function fetchRepoSignals(project, token) {
  const base = `/repos/${project.owner}/${project.repo}`;
  const repoRes = await githubJson(base, token);
  if (!repoRes.ok || !repoRes.data) {
    throw new Error(`Repository ${project.owner}/${project.repo} not found`);
  }
  const defaultBranch = repoRes.data.default_branch || 'main';

  const [releaseRes, tagsRes, pkgRes, commitRes] = await Promise.all([
    githubJson(`${base}/releases/latest`, token),
    githubJson(`${base}/tags?per_page=1`, token),
    githubJson(`${base}/contents/package.json?ref=${encodeURIComponent(defaultBranch)}`, token),
    githubJson(`${base}/commits/${encodeURIComponent(defaultBranch)}`, token),
  ]);

  let manifestVersion = null;
  if (pkgRes.ok && pkgRes.data?.content) {
    try {
      const decoded = Buffer.from(pkgRes.data.content, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      if (typeof parsed.version === 'string') {
        manifestVersion = parsed.version;
      }
    } catch {
      manifestVersion = null;
    }
  }

  return {
    defaultBranch,
    releaseTag: releaseRes.ok && !releaseRes.data?.draft ? releaseRes.data?.tag_name ?? null : null,
    releaseUrl: releaseRes.ok ? releaseRes.data?.html_url ?? null : null,
    releasePublishedAt: releaseRes.ok ? releaseRes.data?.published_at ?? null : null,
    latestTag: tagsRes.ok && Array.isArray(tagsRes.data) ? tagsRes.data[0]?.name ?? null : null,
    manifestVersion,
    commitSha: commitRes.ok ? commitRes.data?.sha ?? null : null,
    commitDate: commitRes.ok
      ? commitRes.data?.commit?.committer?.date ?? commitRes.data?.commit?.author?.date ?? null
      : null,
  };
}

async function loadExistingData() {
  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    return JSON.parse(raw);
  } catch {
    return { generatedAt: null, projects: {} };
  }
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const checkMode = args.has('--check');
  const offlineMode = args.has('--offline');

  const existing = await loadExistingData();

  if (checkMode) {
    const html = await readFile(INDEX_FILE, 'utf8');
    if (!existing.projects || Object.keys(existing.projects).length < PORTFOLIO_REPOS.length) {
      throw new Error(`Missing release snapshot in ${DATA_FILE}; run "npm run sync:releases".`);
    }
    const expectedHtml = applyBadgesToHtml(html, existing.projects);
    if (expectedHtml !== html) {
      throw new Error(
        'public/index.html release badges are out of sync with data/releases.json. Run "npm run sync:apply" or "npm run sync:releases".',
      );
    }
    console.log(
      `Release badges verified (${PORTFOLIO_REPOS.length} projects match data/releases.json).`,
    );
    return;
  }

  const projectsMap = {};
  if (offlineMode) {
    for (const project of PORTFOLIO_REPOS) {
      const prev = existing.projects?.[project.id];
      if (!prev) {
        throw new Error(`Missing cached entry for "${project.id}" in ${DATA_FILE}`);
      }
      projectsMap[project.id] = prev;
    }
  } else {
    const token = resolveGitHubToken();
    let updatedCount = 0;
    let fallbackCount = 0;

    for (const project of PORTFOLIO_REPOS) {
      try {
        const signals = await fetchRepoSignals(project, token);
        projectsMap[project.id] = resolveProjectBadge(project, signals);
        updatedCount += 1;
      } catch (err) {
        const prev = existing.projects?.[project.id];
        if (prev) {
          console.warn(
            `[warn] ${project.owner}/${project.repo}: ${err.message} — keeping cached badge (${prev.label})`,
          );
          projectsMap[project.id] = prev;
          fallbackCount += 1;
        } else {
          console.warn(
            `[warn] ${project.owner}/${project.repo}: ${err.message} — using live fallback`,
          );
          projectsMap[project.id] = resolveProjectBadge(project, {});
          fallbackCount += 1;
        }
      }
    }

    const payload = {
      generatedAt: new Date().toISOString(),
      projects: projectsMap,
    };
    await mkdir(path.dirname(DATA_FILE), { recursive: true });
    await writeFile(DATA_FILE, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(
      `Synced ${updatedCount} projects from GitHub` +
        (fallbackCount > 0 ? ` (${fallbackCount} fallback)` : '') +
        ` -> data/releases.json`,
    );
  }

  const currentHtml = await readFile(INDEX_FILE, 'utf8');
  const nextHtml = applyBadgesToHtml(currentHtml, projectsMap);
  await writeFile(INDEX_FILE, nextHtml, 'utf8');

  for (const project of PORTFOLIO_REPOS) {
    const entry = projectsMap[project.id];
    console.log(`  ${project.id.padEnd(18)} ${entry.label.padEnd(10)} (${entry.source})`);
  }
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  main().catch((err) => {
    console.error(err.message || err);
    process.exitCode = 1;
  });
}
