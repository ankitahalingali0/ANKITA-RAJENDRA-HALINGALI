# ClearLedger Security Specification

## 1. Data Invariants
1. Every document in `users`, `loans`, `emiPayments`, `loanOffers`, and `loanDocuments` is strictly scoped to a verified authenticated user (`request.auth != null && request.auth.token.email_verified == true`).
2. `users/{userId}` documents cannot be listed (`allow list: if false`) and can only be read, created, or updated by the exact owner (`request.auth.uid == userId`).
3. An `EmiPayment` or `LoanDocument` cannot be created unless its referenced `loanId` exists in `/loans/{loanId}` AND belongs to `request.auth.uid`.
4. All `userId`, `uid`, `loanId`, and `createdAt` fields are strictly immutable after document creation.
5. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
6. Every write enforces strict allowlists (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and explicit size/type/range bounds.

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated Loan Read**: Attempt `get` or `list` on `/loans` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Write**: Attempt `create` on `/loans/{id}` with `auth.token.email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Read (PII Leak)**: User A attempts `get` on `/users/userB` -> `PERMISSION_DENIED`.
4. **User Directory Enumeration**: Authenticated user attempts `list` on `/users` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Loan Create**: User A attempts `create` on `/loans/{id}` with `userId: "userB"` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: User A attempts `create` or `update` on `/loans/{id}` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphaned Payment Injection**: User A attempts `create` on `/emiPayments/{id}` referencing a non-existent `loanId` or a `loanId` owned by User B -> `PERMISSION_DENIED`.
8. **Immutable Ownership Tampering**: User A attempts `update` on `/loans/{id}` changing `userId` or `createdAt` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A attempts `create` on `/loans/{id}` with a backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning / Resource Exhaustion**: User A attempts `create` on `/loans/{loanId}` where `loanId` exceeds 128 chars or contains invalid characters -> `PERMISSION_DENIED`.
11. **Oversized Document Payload**: User A attempts `create` on `/loanDocuments/{id}` with `fileSize > 750000` or `dataUrl.size() > 980000` -> `PERMISSION_DENIED`.
12. **Unscoped List Query**: User A attempts `list` on `/loans` without filtering `where("userId", "==", auth.uid)` -> `PERMISSION_DENIED`.
