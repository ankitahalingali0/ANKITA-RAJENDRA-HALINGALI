# ClearLedger Security Specification

## 1. Data Invariants
1. Every document in `users`, `banks`, `loans`, `emiPayments`, `loanOffers`, `loanDocuments`, `creditScores`, `closureCertificates`, and `activityLogs` is strictly scoped to a verified authenticated user (`request.auth != null && request.auth.token.email_verified == true`).
2. Non-admin users cannot list `users/{userId}` and can only read, create, or update their own exact `users/{uid}` document. Only the verified bootstrapped admin (`email_verified == true` and email matching runtime admin) can view system-wide user/loan summaries.
3. An `EmiPayment`, `LoanDocument`, or `ClosureCertificate` cannot be created unless its referenced `loanId` exists in `/loans/{loanId}` AND belongs to `request.auth.uid`.
4. All `userId`, `uid`, `loanId`, and `createdAt` fields are strictly immutable after document creation.
5. `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
6. Every write enforces strict allowlists (`hasAll` + `hasOnly` on create; `affectedKeys().hasOnly(...)` on update) and explicit size/type/range bounds.

## 2. The "Dirty Dozen" Payloads
1. **Unauthenticated Loan Read**: Attempt `get` or `list` on `/loans` with `auth == null` -> `PERMISSION_DENIED`.
2. **Unverified Email Admin Spoof**: Attempt `list` on `/users` with `email == 'ankitahalingali0@gmail.com'` and `email_verified == false` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Read (PII Leak)**: Non-admin User A attempts `get` on `/users/userB` -> `PERMISSION_DENIED`.
4. **Non-Admin User Directory Enumeration**: Non-admin authenticated user attempts `list` on `/users` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Bank/Loan Create**: User A attempts `create` on `/banks/{id}` or `/loans/{id}` with `userId: "userB"` -> `PERMISSION_DENIED`.
6. **Shadow Field Injection**: User A attempts `create` or `update` on `/loans/{id}` with extra field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Orphaned Payment/Certificate Injection**: User A attempts `create` on `/emiPayments/{id}` or `/closureCertificates/{id}` referencing a non-existent or User B's `loanId` -> `PERMISSION_DENIED`.
8. **Immutable Ownership Tampering**: User A attempts `update` on `/banks/{id}` or `/closureCertificates/{id}` changing `userId`, `loanId`, or `createdAt` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A attempts `create` on `/loans/{id}` with a backdated `createdAt` != `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning / Resource Exhaustion**: User A attempts `create` on `/loans/{loanId}` where `loanId` exceeds 128 chars or contains invalid characters -> `PERMISSION_DENIED`.
11. **Oversized Document Payload & Invalid Credit Score**: User A attempts `create` on `/loanDocuments/{id}` with `fileSize > 750000` or `/creditScores/{id}` with `score > 900` -> `PERMISSION_DENIED`.
12. **Unscoped List Query**: Non-admin User A attempts `list` on `/banks`, `/loans`, `/creditScores`, or `/activityLogs` without filtering `where("userId", "==", auth.uid)` -> `PERMISSION_DENIED`.
