import fs from 'node:fs';
import path from 'node:path';
import type { OwnershipLedger } from '../packages/lint-core/index.js';
import { readTextUtf8, writeTextUtf8 } from './fs-utils.js';

const ROOT = path.resolve(
  path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')),
  '..',
);

export const CLAIM_TITLE_PREFIX = '[CLAIM] ';
export const CLAIM_LABEL_NAME = 'story-claim';
export const DEFAULT_CLAIM_DAYS = 14;
export const MAX_CLAIM_DAYS = 30;

export interface RawGhIssue {
  number: number;
  title: string;
  body: string | null;
  state: 'open' | 'closed';
  html_url: string;
  created_at: string;
  updated_at: string;
  pull_request?: unknown;
  labels?: Array<{ name?: string } | string>;
  user: {
    id: number;
    login: string;
  } | null;
}

export interface ParsedClaimPayload {
  infoPath: string;
  storyId?: string;
  title?: string;
  translatorName?: string;
  expiresAt?: string;
  expiresDays?: number;
  note?: string;
}

export interface StoryClaimRecord {
  infoPath: string;
  storyId: string;
  title: string;
  issueNumber: number;
  issueUrl: string;
  claimerGithubId: number;
  claimerLogin: string;
  claimerDisplayName: string;
  claimedAt: string;
  expiresAt: string;
  note: string;
}

export interface ClaimsIndex {
  version: 1;
  updatedAt: string;
  claims: Record<string, StoryClaimRecord>;
}

export interface ClaimActionToClose {
  issueNumber: number;
  infoPath: string;
  reason: 'expired' | 'duplicate' | 'already_translated' | 'invalid';
  comment: string;
}

export interface ReconcileClaimsResult {
  activeClaims: Record<string, StoryClaimRecord>;
  toClose: ClaimActionToClose[];
  toLabel: number[];
}

function clampClaimDays(days: unknown): number {
  const n = Number(days);
  if (!Number.isFinite(n) || n <= 0) return DEFAULT_CLAIM_DAYS;
  return Math.max(1, Math.min(MAX_CLAIM_DAYS, Math.round(n)));
}

function normalizeInfoPath(raw: string): string {
  return raw.trim().replace(/^\/+/, '').replace(/\\/g, '/');
}

export function isValidStoryInfoPath(infoPath: string): boolean {
  return /^[a-z0-9_]+\/[a-zA-Z0-9_.-]+\.json$/i.test(infoPath) && !infoPath.includes('..');
}

function extractJsonBlock(body: string): Partial<ParsedClaimPayload> | null {
  if (!body) return null;
  const fenced = /```json\s*([\s\S]*?)```/i.exec(body);
  const candidate = fenced ? fenced[1].trim() : body.trim();
  if (!candidate.startsWith('{')) return null;
  try {
    const parsed = JSON.parse(candidate) as Partial<ParsedClaimPayload>;
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

export function isClaimIssue(issue: Pick<RawGhIssue, 'title' | 'labels' | 'pull_request'>): boolean {
  if (issue.pull_request) return false;
  if (issue.title.trim().startsWith(CLAIM_TITLE_PREFIX.trim())) return true;
  const labels = issue.labels ?? [];
  return labels.some((l) => (typeof l === 'string' ? l : l?.name) === CLAIM_LABEL_NAME);
}

export function parseClaimIssue(issue: RawGhIssue): StoryClaimRecord | null {
  if (issue.pull_request || !issue.user) return null;
  const trimmedTitle = issue.title.trim();
  const bodyPayload = extractJsonBlock(issue.body ?? '');

  let infoPath = '';
  if (trimmedTitle.toUpperCase().startsWith('[CLAIM]')) {
    infoPath = normalizeInfoPath(trimmedTitle.replace(/^\[CLAIM\]\s*/i, '').split(/\s+/)[0] ?? '');
  }
  if (!infoPath && bodyPayload?.infoPath) {
    infoPath = normalizeInfoPath(String(bodyPayload.infoPath));
  }
  if (!isValidStoryInfoPath(infoPath)) return null;

  const createdMs = Date.parse(issue.created_at);
  const updatedMs = Date.parse(issue.updated_at || issue.created_at);
  const baseMs = Number.isFinite(createdMs) ? createdMs : Date.now();
  const maxAnchorMs = Number.isFinite(updatedMs) ? Math.max(baseMs, updatedMs) : baseMs;

  let expiresMs = baseMs + clampClaimDays(bodyPayload?.expiresDays) * 86_400_000;
  if (bodyPayload?.expiresAt) {
    const parsedExp = Date.parse(bodyPayload.expiresAt);
    if (Number.isFinite(parsedExp)) {
      const capMs = maxAnchorMs + MAX_CLAIM_DAYS * 86_400_000;
      expiresMs = Math.min(parsedExp, capMs);
    }
  }

  const fallbackStoryId = path.basename(infoPath, '.json');
  const displayName = (bodyPayload?.translatorName ?? '').trim() || issue.user.login;

  return {
    infoPath,
    storyId: (bodyPayload?.storyId ?? '').trim() || fallbackStoryId,
    title: (bodyPayload?.title ?? '').trim() || infoPath,
    issueNumber: issue.number,
    issueUrl: issue.html_url,
    claimerGithubId: issue.user.id,
    claimerLogin: issue.user.login,
    claimerDisplayName: displayName,
    claimedAt: new Date(baseMs).toISOString(),
    expiresAt: new Date(expiresMs).toISOString(),
    note: (bodyPayload?.note ?? '').trim().slice(0, 200),
  };
}

export function reconcileClaims(
  openIssues: readonly RawGhIssue[],
  ownershipEntries: OwnershipLedger['entries'],
  nowMs = Date.now(),
): ReconcileClaimsResult {
  const claimIssues = openIssues
    .filter((issue) => issue.state === 'open' && isClaimIssue(issue))
    .sort((a, b) => a.number - b.number);

  const activeClaims: Record<string, StoryClaimRecord> = {};
  const toClose: ClaimActionToClose[] = [];
  const toLabel: number[] = [];

  for (const issue of claimIssues) {
    const hasLabel = (issue.labels ?? []).some(
      (l) => (typeof l === 'string' ? l : l?.name) === CLAIM_LABEL_NAME,
    );
    const parsed = parseClaimIssue(issue);
    if (!parsed) {
      toClose.push({
        issueNumber: issue.number,
        infoPath: '',
        reason: 'invalid',
        comment:
          '⚠️ 未能识别有效的剧情 `infoPath`，请使用 **SC Translation Studio** 内的「认领此话」按钮发起认领。本 Issue 已自动关闭。',
      });
      continue;
    }

    if (!hasLabel) {
      toLabel.push(issue.number);
    }

    const owned = ownershipEntries[parsed.infoPath];
    if (owned && (owned.source === 'human' || owned.source === 'legacy') && owned.filePath) {
      toClose.push({
        issueNumber: issue.number,
        infoPath: parsed.infoPath,
        reason: 'already_translated',
        comment: `🎉 剧情 \`${parsed.infoPath}\` 已存在主库人工译文（署名：${owned.translator || '已有译者'}），本认领自动结束。感谢支持！`,
      });
      continue;
    }

    const expiresMs = Date.parse(parsed.expiresAt);
    if (!Number.isFinite(expiresMs) || expiresMs <= nowMs) {
      toClose.push({
        issueNumber: issue.number,
        infoPath: parsed.infoPath,
        reason: 'expired',
        comment: `⏰ 本认领已于 \`${parsed.expiresAt.slice(0, 10)}\` 到期，系统已自动释放该话认领以便其他译者接力。如仍在翻译中，可在工作台重新点击「认领此话」。`,
      });
      continue;
    }

    const existing = activeClaims[parsed.infoPath];
    if (existing) {
      toClose.push({
        issueNumber: issue.number,
        infoPath: parsed.infoPath,
        reason: 'duplicate',
        comment: `⏳ 剧情 \`${parsed.infoPath}\` 已由 @${existing.claimerLogin}（${existing.claimerDisplayName}）在 #${existing.issueNumber} 先行认领（至 ${existing.expiresAt.slice(0, 10)}），为避免撞车本重复认领已自动关闭。`,
      });
      continue;
    }

    activeClaims[parsed.infoPath] = parsed;
  }

  return { activeClaims, toClose, toLabel };
}

async function ghApi<T>(token: string, apiPath: string, init: RequestInit = {}): Promise<T> {
  const resp = await fetch(`https://api.github.com${apiPath}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'Content-Type': 'application/json',
      ...(init.headers ?? {}),
    },
  });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`GitHub API ${init.method ?? 'GET'} ${apiPath} failed (${resp.status}): ${txt.slice(0, 300)}`);
  }
  if (resp.status === 204) return undefined as T;
  return (await resp.json()) as T;
}

async function ensureClaimLabel(token: string, owner: string, repo: string): Promise<void> {
  try {
    await ghApi(token, `/repos/${owner}/${repo}/labels/${encodeURIComponent(CLAIM_LABEL_NAME)}`);
  } catch {
    try {
      await ghApi(token, `/repos/${owner}/${repo}/labels`, {
        method: 'POST',
        body: JSON.stringify({
          name: CLAIM_LABEL_NAME,
          color: 'f59e0b',
          description: 'SC Translation Studio 译者单话认领标记（防撞车）',
        }),
      });
    } catch (err) {
      console.warn(`[sync-claims] Unable to create label ${CLAIM_LABEL_NAME}: ${String(err)}`);
    }
  }
}

async function fetchAllOpenIssues(token: string, owner: string, repo: string): Promise<RawGhIssue[]> {
  const all: RawGhIssue[] = [];
  for (let page = 1; page <= 10; page += 1) {
    const batch = await ghApi<RawGhIssue[]>(
      token,
      `/repos/${owner}/${repo}/issues?state=open&per_page=100&page=${page}`,
    );
    all.push(...batch);
    if (batch.length < 100) break;
  }
  return all;
}

async function runCli(): Promise<void> {
  const apply = process.argv.includes('--apply');
  const token = (process.env.GITHUB_TOKEN || '').trim();
  const [owner, repo] = (process.env.GITHUB_REPOSITORY || 'Yiyiko/SCTranslationData-zh').split('/');

  if (!token) {
    throw new Error('GITHUB_TOKEN is required to sync claims.');
  }

  const ownershipPath = path.join(ROOT, 'meta', 'ownership.json');
  const ledger: OwnershipLedger = fs.existsSync(ownershipPath)
    ? (JSON.parse(readTextUtf8(ownershipPath)) as OwnershipLedger)
    : { version: 1, updatedAt: new Date().toISOString(), entries: {} };

  if (apply) {
    await ensureClaimLabel(token, owner, repo);
  }

  const openIssues = await fetchAllOpenIssues(token, owner, repo);
  const result = reconcileClaims(openIssues, ledger.entries);

  if (apply) {
    for (const num of result.toLabel) {
      try {
        await ghApi(token, `/repos/${owner}/${repo}/issues/${num}/labels`, {
          method: 'POST',
          body: JSON.stringify({ labels: [CLAIM_LABEL_NAME] }),
        });
      } catch (err) {
        console.warn(`[sync-claims] Failed to add label to #${num}: ${String(err)}`);
      }
    }

    for (const action of result.toClose) {
      try {
        await ghApi(token, `/repos/${owner}/${repo}/issues/${action.issueNumber}/comments`, {
          method: 'POST',
          body: JSON.stringify({ body: action.comment }),
        });
        await ghApi(token, `/repos/${owner}/${repo}/issues/${action.issueNumber}`, {
          method: 'PATCH',
          body: JSON.stringify({ state: 'closed' }),
        });
        console.info(`[sync-claims] Closed #${action.issueNumber} (${action.reason}): ${action.infoPath}`);
      } catch (err) {
        console.warn(`[sync-claims] Failed to close #${action.issueNumber}: ${String(err)}`);
      }
    }
  }

  const sortedClaims: Record<string, StoryClaimRecord> = {};
  for (const key of Object.keys(result.activeClaims).sort()) {
    sortedClaims[key] = result.activeClaims[key];
  }

  const outPath = path.join(ROOT, 'meta', 'claims.json');
  const prevClaimsJson = fs.existsSync(outPath)
    ? (JSON.parse(readTextUtf8(outPath)) as ClaimsIndex).claims
    : null;
  const changed = JSON.stringify(prevClaimsJson) !== JSON.stringify(sortedClaims);

  if (changed || !fs.existsSync(outPath)) {
    const index: ClaimsIndex = {
      version: 1,
      updatedAt: new Date().toISOString(),
      claims: sortedClaims,
    };
    writeTextUtf8(outPath, `${JSON.stringify(index, null, 2)}\n`);
    console.info(`[sync-claims] Wrote meta/claims.json (${Object.keys(sortedClaims).length} active claims).`);
  } else {
    console.info(`[sync-claims] meta/claims.json unchanged (${Object.keys(sortedClaims).length} active claims).`);
  }
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]).toLowerCase() ===
    path.resolve(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')).toLowerCase();

if (isEntrypoint) {
  runCli().catch((err) => {
    console.error('[sync-claims] Fatal error:', err);
    process.exit(1);
  });
}
