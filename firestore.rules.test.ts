/**
 * Firestore Security Rules Verification Suite (Phase 0 TDD)
 * Designed for @firebase/rules-unit-testing against firestore.rules.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actorUid: string | null;
  emailVerified: boolean;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unverified Email Write on UserProfile',
    actorUid: 'user_unverified',
    emailVerified: false,
    operation: 'create',
    path: 'users/user_unverified',
    payload: {
      uid: 'user_unverified',
      displayName: 'Unverified Actor',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Cross-Tenant PII Read on UserProfile',
    actorUid: 'user_attacker',
    emailVerified: true,
    operation: 'get',
    path: 'users/user_victim',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Shadow Ghost Field Injection on AiMemoryItem',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_victim/memories/mem_shadow',
    payload: {
      id: 'mem_shadow',
      ownerId: 'user_victim',
      fact: 'Prefers Hinglish',
      category: 'preference',
      pinned: false,
      isAdmin: true,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Owner Spoofing on Memory Create',
    actorUid: 'user_attacker',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_attacker/memories/mem_spoof',
    payload: {
      id: 'mem_spoof',
      ownerId: 'user_victim',
      fact: 'Spoofed ownership',
      category: 'context',
      pinned: false,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Orphaned Subcollection Write Without Parent User Doc',
    actorUid: 'user_orphan',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_orphan/memories/mem_orphan',
    payload: {
      id: 'mem_orphan',
      ownerId: 'user_orphan',
      fact: 'No parent profile',
      category: 'context',
      pinned: false,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'ID Poisoning With Invalid Characters',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'create',
    path: 'publishedApps/bad id!@#',
    payload: {
      id: 'bad id!@#',
      ownerId: 'user_victim',
      title: 'Bad ID App',
      tagline: 'Invalid id',
      category: 'Utility',
      html: '<!doctype html><html><body>Hi</body></html>',
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Timestamp Forgery on CallSummary',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_victim/callSummaries/sum_forged',
    payload: {
      id: 'sum_forged',
      ownerId: 'user_victim',
      title: 'Backdated summary',
      summary: 'Forged timestamp attempt',
      actionItems: ['Call vendor'],
      turnCount: 4,
      createdAt: new Date('2020-01-01T00:00:00Z'),
      updatedAt: new Date('2020-01-01T00:00:00Z'),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Immutable OwnerId Update on KnowledgeDoc',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'update',
    path: 'users/user_victim/knowledgeDocs/doc_1',
    payload: {
      ownerId: 'user_attacker',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Array Size & Element Poisoning on CallSummary',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'create',
    path: 'users/user_victim/callSummaries/sum_arr',
    payload: {
      id: 'sum_arr',
      ownerId: 'user_victim',
      title: 'Bad array',
      summary: 'Invalid array element type',
      actionItems: [12345],
      turnCount: 2,
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Oversized HTML Denial-of-Wallet Payload on PublishedMiniApp',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'create',
    path: 'publishedApps/app_oversized',
    payload: {
      id: 'app_oversized',
      ownerId: 'user_victim',
      title: 'Giant HTML',
      tagline: 'Too big',
      category: 'Utility',
      html: 'x'.repeat(530000),
      createdAt: 'SERVER_TIMESTAMP',
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Blanket List Scraping on PublishedMiniApp',
    actorUid: 'user_attacker',
    emailVerified: true,
    operation: 'list',
    path: 'publishedApps',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Ghost Key Update on PublishedMiniApp',
    actorUid: 'user_victim',
    emailVerified: true,
    operation: 'update',
    path: 'publishedApps/app_1',
    payload: {
      title: 'Updated App',
      verifiedBadge: true,
      updatedAt: 'SERVER_TIMESTAMP',
    },
    expected: 'PERMISSION_DENIED',
  },
];

export async function runDirtyDozenAssertions(
  assertFailsFn: (promise: Promise<unknown>) => Promise<unknown>,
  executeCase: (testCase: DirtyDozenCase) => Promise<unknown>
): Promise<{ passed: number; total: number }> {
  let passed = 0;
  for (const tc of DIRTY_DOZEN_TESTS) {
    await assertFailsFn(executeCase(tc));
    passed += 1;
  }
  return { passed, total: DIRTY_DOZEN_TESTS.length };
}
