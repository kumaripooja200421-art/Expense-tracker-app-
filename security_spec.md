# Ledgerwise Firestore Security Specification

## 1. Data Invariants
1. Every document lives strictly under `/users/{userId}/...` and carries `ownerId == request.auth.uid`.
2. Only signed-in users with `email_verified == true` can read, list, create, update, or delete their own documents.
3. `ownerId` and `createdAt` are immutable after document creation.
4. `createdAt` (on create) and `updatedAt` (on create/update) must equal `request.time` (server timestamp).
5. All string fields enforce explicit length caps matching `firebase-blueprint.json`.
6. All document IDs (`userId`, `settingId`, `transactionId`, `evaluationId`, `planId`, `monthKey`) match `^[a-zA-Z0-9_\-]+$` and are `<= 128` characters.
7. List queries enforce `resource.data.ownerId == request.auth.uid` on the server — never delegated solely to the client.
8. Unknown / shadow fields are rejected via `keys().hasAll(...)` + `keys().hasOnly(...)` on create and `diff().affectedKeys().hasOnly(...)` on update.

## 2. The "Dirty Dozen" Attack Payloads (All Must Yield `PERMISSION_DENIED`)
1. **Cross-user transaction read**: User A calls `get('/users/userB/transactions/tx1')`.
2. **Cross-user list query**: User A calls `list('/users/userB/transactions')`.
3. **Unverified email write**: User with `email_verified: false` attempts `create('/users/userA/transactions/tx1', ...)`.
4. **Owner spoofing**: User A creates `/users/userA/transactions/tx1` with `ownerId: "userB"`.
5. **Shadow field injection on create**: User A creates a transaction with extra field `isAdmin: true`.
6. **Shadow field injection on update**: User A updates a transaction adding `verified: true`.
7. **Immutable field mutation**: User A updates `ownerId` or `createdAt` on an existing transaction.
8. **Forged client timestamp**: User A creates a transaction with `createdAt: Timestamp(2020-01-01)`.
9. **Oversized string poisoning**: User A creates a transaction with a 5,000-char `title`.
10. **Invalid enum / negative amount**: User A creates a transaction with `amount: -50` or `type: "hack"`.
11. **ID poisoning**: User A creates a document at `/users/userA/transactions/${'x'.repeat(200)}`.
12. **Unbounded array injection on feedback report**: User A creates a feedback report with `whereToInvest.size() > 10` or `whereNotToSpend.size() > 10`.
