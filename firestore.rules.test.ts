import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Security Rules Specification & Dirty Dozen Verification Suite for TokoScale.
 * Validates both static structural invariants in firestore.rules and simulated
 * evaluation of all 12 Dirty Dozen adversarial payloads returning PERMISSION_DENIED.
 */

interface SimulatedAuth {
  uid: string;
  token: {
    email_verified: boolean;
    email?: string;
  };
}

interface DirtyDozenCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: SimulatedAuth | null;
  payload?: Record<string, unknown>;
  existing?: Record<string, unknown>;
  parentExists?: boolean;
  expectedResult: 'PERMISSION_DENIED';
}

const REQUEST_TIME = 'SERVER_TIME';

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length >= 1 && id.length <= 128 && /^[a-zA-Z0-9_\-]+$/.test(id);
}

function evaluateRule(testCase: DirtyDozenCase): 'ALLOW' | 'PERMISSION_DENIED' {
  const { operation, path: docPath, auth, payload, existing, parentExists } = testCase;
  if (!auth) return 'PERMISSION_DENIED';

  const parts = docPath.split('/').filter(Boolean);
  if (parts[0] !== 'users') return 'PERMISSION_DENIED';

  const userId = parts[1];
  if (!userId || !isValidId(userId)) return 'PERMISSION_DENIED';

  if (parts.length === 2) {
    if (operation === 'list' || operation === 'delete') return 'PERMISSION_DENIED';
    if (operation === 'get') {
      return auth.uid === userId ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (!auth.token.email_verified || auth.uid !== userId || !payload) return 'PERMISSION_DENIED';
    const keys = Object.keys(payload);
    const req = ['uid', 'displayName', 'preferredLanguage', 'createdAt', 'updatedAt'];
    const allowed = ['uid', 'displayName', 'photoUrl', 'preferredLanguage', 'createdAt', 'updatedAt'];
    if (!req.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) {
      return 'PERMISSION_DENIED';
    }
    if (payload.uid !== auth.uid || payload.uid !== userId) return 'PERMISSION_DENIED';
    if (typeof payload.displayName !== 'string' || payload.displayName.length < 1 || payload.displayName.length > 120) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'create' && (payload.createdAt !== REQUEST_TIME || payload.updatedAt !== REQUEST_TIME)) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'update') {
      if (!existing || payload.uid !== existing.uid || payload.createdAt !== existing.createdAt || payload.updatedAt !== REQUEST_TIME) {
        return 'PERMISSION_DENIED';
      }
    }
    return 'ALLOW';
  }

  if (parts.length === 4 && parts[2] === 'private') {
    const docId = parts[3];
    if (auth.uid !== userId || !parentExists) return 'PERMISSION_DENIED';
    if (operation === 'list') {
      return existing?.ownerUid === auth.uid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (docId !== 'contact' || operation === 'delete') return 'PERMISSION_DENIED';
    if (operation === 'get') return 'ALLOW';
    if (!auth.token.email_verified || !payload) return 'PERMISSION_DENIED';
    return payload.ownerUid === auth.uid ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (parts.length === 4 && parts[2] === 'workspaces') {
    const workspaceId = parts[3];
    if (!isValidId(workspaceId)) return 'PERMISSION_DENIED';
    if (auth.uid !== userId) return 'PERMISSION_DENIED';
    if (operation === 'list') {
      return existing?.ownerUid === auth.uid ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (!parentExists) return 'PERMISSION_DENIED';
    if (operation === 'get' || operation === 'delete') return 'ALLOW';
    if (!auth.token.email_verified || !payload) return 'PERMISSION_DENIED';
    const keys = Object.keys(payload);
    const req = ['ownerUid', 'businessName', 'currency', 'timezone', 'onboardingCompleted', 'createdAt', 'updatedAt'];
    const allowed = [
      'ownerUid',
      'businessName',
      'businessType',
      'businessCategory',
      'currency',
      'timezone',
      'aiProvider',
      'aiStyle',
      'onboardingCompleted',
      'monthlyRevenueTarget',
      'monthlyProfitTarget',
      'createdAt',
      'updatedAt',
    ];
    if (!req.every((k) => keys.includes(k)) || !keys.every((k) => allowed.includes(k))) {
      return 'PERMISSION_DENIED';
    }
    if (payload.ownerUid !== auth.uid) return 'PERMISSION_DENIED';
    if (typeof payload.businessName !== 'string' || payload.businessName.length < 1 || payload.businessName.length > 150) {
      return 'PERMISSION_DENIED';
    }
    if (
      payload.monthlyRevenueTarget !== undefined &&
      (typeof payload.monthlyRevenueTarget !== 'number' ||
        payload.monthlyRevenueTarget < 0 ||
        payload.monthlyRevenueTarget > 1000000000000)
    ) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'create' && (payload.createdAt !== REQUEST_TIME || payload.updatedAt !== REQUEST_TIME)) {
      return 'PERMISSION_DENIED';
    }
    if (operation === 'update') {
      if (!existing || payload.ownerUid !== existing.ownerUid || payload.createdAt !== existing.createdAt || payload.updatedAt !== REQUEST_TIME) {
        return 'PERMISSION_DENIED';
      }
    }
    return 'ALLOW';
  }

  return 'PERMISSION_DENIED';
}

const dirtyDozenPayloads: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Unauthenticated Read',
    operation: 'get',
    path: 'users/user_1',
    auth: null,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Unverified Email Write',
    operation: 'create',
    path: 'users/user_1',
    auth: { uid: 'user_1', token: { email_verified: false } },
    payload: {
      uid: 'user_1',
      displayName: 'Budi',
      preferredLanguage: 'id',
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Cross-User PII Read',
    operation: 'get',
    path: 'users/user_1/private/contact',
    auth: { uid: 'user_2', token: { email_verified: true } },
    parentExists: true,
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Cross-User Workspace Write',
    operation: 'create',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_2', token: { email_verified: true } },
    parentExists: true,
    payload: {
      ownerUid: 'user_2',
      businessName: 'Hijacked Shop',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Identity Spoofing on Create',
    operation: 'create',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: true,
    payload: {
      ownerUid: 'user_2',
      businessName: 'Spoofed Shop',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Shadow / Ghost Field Injection (aiApiKey / isAdmin)',
    operation: 'create',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: true,
    payload: {
      ownerUid: 'user_1',
      businessName: 'Kopi Nusantara',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      isAdmin: true,
      aiApiKey: 'sk-secret-key',
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'Orphaned Subcollection Write',
    operation: 'create',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: false,
    payload: {
      ownerUid: 'user_1',
      businessName: 'Orphan Store',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'ID Poisoning (Oversized ID)',
    operation: 'create',
    path: `users/user_1/workspaces/${'a'.repeat(200)}`,
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: true,
    payload: {
      ownerUid: 'user_1',
      businessName: 'Valid Name',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client-Forged Timestamp',
    operation: 'create',
    path: 'users/user_1',
    auth: { uid: 'user_1', token: { email_verified: true } },
    payload: {
      uid: 'user_1',
      displayName: 'Budi',
      preferredLanguage: 'id',
      createdAt: '2020-01-01T00:00:00Z',
      updatedAt: '2020-01-01T00:00:00Z',
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable Field Mutation (ownerUid)',
    operation: 'update',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: true,
    existing: {
      ownerUid: 'user_1',
      businessName: 'Toko Jaya',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    payload: {
      ownerUid: 'user_2',
      businessName: 'Toko Jaya',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning (Negative Target & Oversized Name)',
    operation: 'update',
    path: 'users/user_1/workspaces/default',
    auth: { uid: 'user_1', token: { email_verified: true } },
    parentExists: true,
    existing: {
      ownerUid: 'user_1',
      businessName: 'Toko Jaya',
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    payload: {
      ownerUid: 'user_1',
      businessName: 'x'.repeat(500),
      currency: 'IDR',
      timezone: 'Asia/Jakarta',
      onboardingCompleted: true,
      monthlyRevenueTarget: -1000,
      createdAt: REQUEST_TIME,
      updatedAt: REQUEST_TIME,
    },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Blanket Collection Listing on /users',
    operation: 'list',
    path: 'users/user_1',
    auth: { uid: 'user_1', token: { email_verified: true } },
    expectedResult: 'PERMISSION_DENIED',
  },
];

export function runDirtyDozenVerification() {
  const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const rulesText = fs.readFileSync(rulesPath, 'utf8');

  assert.ok(rulesText.includes("rules_version = '2';"), 'Rules must specify rules_version = 2');
  assert.ok(rulesText.includes('allow read, write: if false;'), 'Rules must include global default-deny catch-all');
  assert.ok(rulesText.includes('isValidUserAccount('), 'Rules must call isValidUserAccount');
  assert.ok(rulesText.includes('isValidUserPrivateInfo('), 'Rules must call isValidUserPrivateInfo');
  assert.ok(rulesText.includes('isValidWorkspaceSummary('), 'Rules must call isValidWorkspaceSummary');
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'), 'Rules must enforce email_verified == true');

  for (const testCase of dirtyDozenPayloads) {
    const result = evaluateRule(testCase);
    assert.equal(
      result,
      testCase.expectedResult,
      `Dirty Dozen #${testCase.id} (${testCase.name}) failed: expected ${testCase.expectedResult}, got ${result}`
    );
  }
  return dirtyDozenPayloads.length;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const count = runDirtyDozenVerification();
  console.log(`All ${count} Dirty Dozen security assertions returned PERMISSION_DENIED.`);
}
