import path from 'node:path';
import type { OwnershipLedger } from '../packages/lint-core/index.js';
import type { GatekeeperDecision } from './gatekeeper-check.js';
import { readTextUtf8, writeTextUtf8 } from './fs-utils.js';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');

function main(): void {
  const decisionPath = process.argv[2];
  const prAuthorId = Number(process.argv[3]);
  const prAuthorLogin = process.argv[4] ?? '';

  if (!decisionPath || !Number.isFinite(prAuthorId) || !prAuthorLogin) {
    console.error('Usage: tsx scripts/update-ownership.ts <decision.json> <githubId> <githubLogin>');
    process.exit(2);
  }

  const decision = JSON.parse(readTextUtf8(decisionPath)) as GatekeeperDecision;
  const ledgerPath = path.join(ROOT, 'meta', 'ownership.json');
  const ledger = JSON.parse(readTextUtf8(ledgerPath)) as OwnershipLedger;
  const nowIso = new Date().toISOString();

  for (const item of decision.claimedStories) {
    const prev = ledger.entries[item.infoPath];
    if (item.mode === 'co_owner_patch' && prev) {
      const coOwners = prev.coOwners ?? [];
      if (!coOwners.some((c) => c.githubId === prAuthorId)) {
        coOwners.push({ githubId: prAuthorId, login: prAuthorLogin, translator: item.translator });
      }
      ledger.entries[item.infoPath] = {
        ...prev,
        filePath: item.filePath,
        translator: item.translator,
        coOwners,
        updatedAt: nowIso,
      };
    } else {
      ledger.entries[item.infoPath] = {
        infoPath: item.infoPath,
        storyId: item.storyId,
        filePath: item.filePath,
        source: 'human',
        translator: item.translator,
        ownerGithubId: prAuthorId,
        ownerGithubLogin: prAuthorLogin,
        updatedAt: nowIso,
      };
    }
  }

  for (const removed of decision.removedStories ?? []) {
    delete ledger.entries[removed.infoPath];
  }

  ledger.updatedAt = nowIso;
  writeTextUtf8(ledgerPath, JSON.stringify(ledger, null, 2) + '\n');
  console.info(
    `[update-ownership] Updated ${decision.claimedStories.length} entries for @${prAuthorLogin} (${prAuthorId}).`,
  );
}

main();
