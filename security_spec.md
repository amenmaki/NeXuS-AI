# Security Specification: NeXuS Cloud Sync, Age Controls & API Key Registry

## 1. Data Invariants
1. **Strict Ownership**: Documents under `/users/{userId}/chats/{chatId}`, `/users/{userId}/profile/{docId}`, and `/users/{userId}/apiKeys/{keyId}` can only be accessed by an authenticated, email-verified user whose `request.auth.uid == userId` and `data.userId == request.auth.uid`.
2. **Relational Subcollection Gate**: A `ChatMessage` under `/users/{userId}/chats/{chatId}/messages/{messageId}` cannot exist without a valid parent `ChatSession` owned by the same verified `userId`.
3. **Immutable Ownership & Identifiers**: `id`, `userId`, `chatId`, `maskedKey`, and `createdAt` cannot be modified after creation. Messages are append-only/deletable. Age profile doc deletion is blocked to prevent quota bypass.
4. **Temporal & Volumetric Integrity**: `createdAt` and `updatedAt` must equal `request.time` on write; all IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars); strings and integers enforce strict size and range bounds.
5. **Email Verification**: Unverified users (`request.auth.token.email_verified != true`) are denied read/write access to cloud data.

## 2. Adversarial "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/u1/chats/c1` with `auth == null`.
2. **Unverified Email Write**: `CREATE /users/u1/profile/settings` where `auth.uid == 'u1'` and `auth.token.email_verified == false`.
3. **Cross-User Read**: `GET /users/u1/profile/settings` where `auth.uid == 'u2'`.
4. **Cross-User List**: `LIST /users/u1/apiKeys` where `auth.uid == 'u2'`.
5. **Identity Spoofing on Create**: `CREATE /users/u1/chats/c1` where `auth.uid == 'u1'` but `data.userId == 'u2'`.
6. **Shadow / Ghost Field Injection**: `CREATE /users/u1/profile/settings` including `{ isAdmin: true }` alongside valid fields.
7. **ID Poisoning**: `CREATE /users/u1/apiKeys/invalid id with spaces!` or `129+` character ID.
8. **Client Timestamp Forgery**: `CREATE /users/u1/chats/c1` with `createdAt` set to a past client timestamp instead of `request.time`.
9. **Immutable Field Mutation**: `UPDATE /users/u1/apiKeys/k1` attempting to change `maskedKey` or `userId`.
10. **Oversized Message Denial-of-Wallet**: `CREATE /users/u1/chats/c1/messages/m1` with `text` > 32000 characters.
11. **Invalid Age Profile Bounds**: `UPDATE /users/u1/profile/settings` with `dailyLimitMinutes: 999999` or `ageGroup: "superuser"`.
12. **Orphaned Message Write**: `CREATE /users/u1/chats/nonexistent_chat/messages/m1` when parent chat does not exist.
