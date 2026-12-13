import { describe, expect, it } from 'vitest';
import {
  isClaimIssue,
  parseClaimIssue,
  reconcileClaims,
  type RawGhIssue,
} from '../scripts/sync-claims.js';

function makeIssue(overrides: Partial<RawGhIssue>): RawGhIssue {
  return {
    number: 101,
    title: '[CLAIM] produce_events/100100101.json',
    body: [
      '```json',
      JSON.stringify({
        infoPath: 'produce_events/100100101.json',
        storyId: '100100101',
        title: '测试剧情 #1',
        translatorName: '真乃推',
        expiresDays: 14,
        note: '预计本周末翻完',
      }),
      '```',
    ].join('\n'),
    state: 'open',
    html_url: 'https://github.com/Yiyiko/SCTranslationData-zh/issues/101',
    created_at: '2026-12-10T00:00:00.000Z',
    updated_at: '2026-12-10T00:00:00.000Z',
    labels: [],
    user: { id: 12345, login: 'manofan' },
    ...overrides,
  };
}

describe('story claims reconciliation', () => {
  it('parses valid [CLAIM] issue with structured JSON payload', () => {
    const issue = makeIssue({});
    expect(isClaimIssue(issue)).toBe(true);
    const parsed = parseClaimIssue(issue);
    expect(parsed).not.toBeNull();
    expect(parsed?.infoPath).toBe('produce_events/100100101.json');
    expect(parsed?.claimerDisplayName).toBe('真乃推');
    expect(parsed?.expiresAt).toBe('2026-12-24T00:00:00.000Z');
  });

  it('keeps earliest claim and closes duplicate claims for the same infoPath', () => {
    const now = Date.parse('2026-12-13T00:00:00.000Z');
    const first = makeIssue({ number: 10, user: { id: 1, login: 'alice' } });
    const dup = makeIssue({ number: 11, user: { id: 2, login: 'bob' } });
    const res = reconcileClaims([dup, first], {}, now);

    expect(Object.keys(res.activeClaims)).toEqual(['produce_events/100100101.json']);
    expect(res.activeClaims['produce_events/100100101.json'].claimerLogin).toBe('alice');
    expect(res.toClose).toHaveLength(1);
    expect(res.toClose[0]).toMatchObject({ issueNumber: 11, reason: 'duplicate' });
    expect(res.toLabel).toEqual([10, 11]);
  });

  it('closes expired claims automatically', () => {
    const now = Date.parse('2026-12-25T00:00:00.000Z');
    const issue = makeIssue({ number: 20, labels: [{ name: 'story-claim' }] });
    const res = reconcileClaims([issue], {}, now);

    expect(Object.keys(res.activeClaims)).toHaveLength(0);
    expect(res.toClose).toHaveLength(1);
    expect(res.toClose[0]).toMatchObject({ issueNumber: 20, reason: 'expired' });
  });

  it('auto-closes claims whose story already has human translation in ownership ledger', () => {
    const now = Date.parse('2026-12-13T00:00:00.000Z');
    const issue = makeIssue({ number: 30, labels: [{ name: 'story-claim' }] });
    const res = reconcileClaims(
      [issue],
      {
        'produce_events/100100101.json': {
          infoPath: 'produce_events/100100101.json',
          storyId: '100100101',
          filePath: 'data/story/test.csv',
          source: 'human',
          translator: '真乃推',
          ownerGithubId: 12345,
          ownerGithubLogin: 'manofan',
          updatedAt: '2026-12-12T00:00:00.000Z',
        },
      },
      now,
    );

    expect(Object.keys(res.activeClaims)).toHaveLength(0);
    expect(res.toClose).toHaveLength(1);
    expect(res.toClose[0]).toMatchObject({ issueNumber: 30, reason: 'already_translated' });
  });
});
