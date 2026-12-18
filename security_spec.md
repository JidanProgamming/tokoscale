# TokoScale Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only Root Account**: `/users/{userId}` can only be read by `request.auth.uid == userId` and written by a verified user (`request.auth.token.email_verified == true`) whose UID matches `{userId}` and incoming `uid`.
2. **PII Isolation (Split Collection)**: Contact PII (`email`, `phone`, `address`) is isolated in `/users/{userId}/private/contact` and gated on parent `/users/{userId}` ownership (`get()`). No other user can read or list another user's PII.
3. **Orphan Prevention (Master Gate)**: Subcollections (`/users/{userId}/private/{docId}` and `/users/{userId}/workspaces/{workspaceId}`) verify parent `/users/{userId}` existence and ownership via `exists()`/`get()`.
4. **Zero Secret Leakage**: Encrypted or plaintext third-party AI API keys remain exclusively on the backend Cloud SQL database and are never permitted in Firestore documents.
5. **Strict Schema & Size Bounds**: Every collection enforces `keys().hasAll(...)` and `keys().hasOnly(...)` with explicit string `.size()` and numeric range constraints.
6. **Temporal & Identity Immutability**: `createdAt` must equal `request.time` on `create` and remain unchanged on `update`; `updatedAt` must equal `request.time` on every write; `uid`/`ownerUid` are immutable.
7. **ID Poisoning Guard**: Every document path variable (`{userId}`, `{workspaceId}`) enforces `^[a-zA-Z0-9_\-]+$` and length `<= 128`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read/Write**: Read or write `/users/user_1` with `auth: null`. -> `PERMISSION_DENIED`
2. **Unverified Email Write**: Create `/users/user_1` with `email_verified: false`. -> `PERMISSION_DENIED`
3. **Cross-User PII Read**: User `user_2` reads `/users/user_1/private/contact`. -> `PERMISSION_DENIED`
4. **Cross-User Workspace Write**: User `user_2` writes `/users/user_1/workspaces/default`. -> `PERMISSION_DENIED`
5. **Identity Spoofing on Create**: User `user_1` creates `/users/user_1/workspaces/default` with `ownerUid: "user_2"`. -> `PERMISSION_DENIED`
6. **Shadow / Ghost Field Injection**: User `user_1` includes `isAdmin: true` or `aiApiKey: "sk-secret"` in workspace payload. -> `PERMISSION_DENIED`
7. **Orphaned Subcollection Write**: Create `/users/user_1/workspaces/default` before `/users/user_1` exists. -> `PERMISSION_DENIED`
8. **ID Poisoning (Path Traversal / Oversized ID)**: Write `/users/user_1/workspaces/${"a".repeat(200)}` or `bad$id!`. -> `PERMISSION_DENIED`
9. **Client-Forged Timestamp**: Create `/users/user_1` with `createdAt: Timestamp(2020-01-01)` instead of `request.time`. -> `PERMISSION_DENIED`
10. **Immutable Field Mutation**: Update `/users/user_1/workspaces/default` changing `ownerUid` or `createdAt`. -> `PERMISSION_DENIED`
11. **Value Type / Size Poisoning**: Update `businessName` with a `10000`-character string or negative `monthlyRevenueTarget: -500`. -> `PERMISSION_DENIED`
12. **Blanket Collection Listing**: List `/users` or list `/users/user_1/workspaces` without matching `ownerUid`. -> `PERMISSION_DENIED`
