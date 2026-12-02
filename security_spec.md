# Security Specification & Payload-First Security TDD

## 1. Data Invariants
1. **User Profile Isolation (`/users/{userId}`)**:
   - Only the authenticated, verified owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) can read, create, update, or delete their profile.
   - `uid` must match `userId` and `request.auth.uid` and is immutable after creation.
   - `createdAt` is pinned to `request.time` on create and immutable thereafter; `updatedAt` must equal `request.time`.
2. **Master Gate Relational Sync (`/users/{userId}/memories/{memoryId}`, `knowledgeDocs`, `callSummaries`, `vaultSnapshots`)**:
   - Every sub-collection record must reference an existing parent `/users/{userId}` document (`exists(...) && get(...).data.uid == request.auth.uid` on single-doc access/writes).
   - `ownerId` must match `userId` and `request.auth.uid`, and is immutable on update.
   - All document IDs (`userId`, `memoryId`, `docId`, `summaryId`, `snapshotId`, `appId`) must satisfy `^[a-zA-Z0-9_\\-]+$` and length `<= 128`.
   - Every string field enforces strict `.size()` bounds and arrays (e.g., `actionItems`) enforce `.size() <= 10` plus element type validation.
3. **Shareable Mini-Apps (`/publishedApps/{appId}`)**:
   - Contains **zero PII** (no `email`, `phone`, `address`, or personal identifiers).
   - Single-document `get` is permitted for valid `appId` so `?app=<appId>` links open seamlessly, while `list` queries are strictly locked to `isSignedIn() && resource.data.ownerId == request.auth.uid`.
   - `create`, `update`, and `delete` require `request.auth.token.email_verified == true` and `ownerId == request.auth.uid`, with `html.size() <= 524288`.

## 2. The "Dirty Dozen" Payloads (Expected: `PERMISSION_DENIED`)
1. **Unverified Email Write**: Creating `/users/u1` when `request.auth.token.email_verified == false`:
   `{ "uid": "u1", "displayName": "Spoof", "createdAt": "<SERVER_TIMESTAMP>", "updatedAt": "<SERVER_TIMESTAMP>" }`
2. **Cross-Tenant Profile Read**: Authenticated `u2` executing `get(/users/u1)` containing user PII (`email`, `savedCity`).
3. **Shadow Ghost Field Injection**: Creating `/users/u1/memories/m1` with extra `"isAdmin": true`:
   `{ "id": "m1", "ownerId": "u1", "fact": "Likes masala chai", "category": "preference", "pinned": true, "isAdmin": true, "createdAt": "<SERVER_TIMESTAMP>", "updatedAt": "<SERVER_TIMESTAMP>" }`
4. **Owner Spoofing on Subcollection Create**: Authenticated `u2` creating `/users/u2/memories/m2` with `"ownerId": "u1"`.
5. **Orphaned Subcollection Write**: Creating `/users/u_no_profile/memories/m3` when parent `/users/u_no_profile` does not exist.
6. **Document ID Poisoning**: Creating `/publishedApps/bad..path%20id` or 200-char random ID violating `^[a-zA-Z0-9_\\-]+$`.
7. **Timestamp Forgery**: Creating `/users/u1/callSummaries/c1` with client-backdated `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time`.
8. **Immutable Field Tampering**: Updating `/users/u1/knowledgeDocs/d1` to mutate `ownerId` or `createdAt`.
9. **Array Exhaustion / Value Poisoning**: Creating `/users/u1/callSummaries/c2` with 25 items in `actionItems` (exceeding max 10) or `actionItems: [12345]`.
10. **Denial-of-Wallet Oversized String**: Creating `/publishedApps/app_big` with `html` string > 524,288 bytes or `fact` > 500 chars.
11. **Blanket List Scraping**: Any user executing `list` across `/publishedApps` or `/users` without matching `resource.data.ownerId == request.auth.uid`.
12. **Ghost Key Update on Published App**: Owner updating `/publishedApps/app1` with an unapproved field `affectedKeys: ["html", "verifiedBadge"]`.
