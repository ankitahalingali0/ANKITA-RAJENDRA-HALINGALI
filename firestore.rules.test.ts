/**
 * Security Rule Verification Specification for ClearLedger
 * Verifies all "Dirty Dozen" adversarial payloads against firestore.rules invariants.
 */

export interface DirtyDozenCase {
  id: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  description: string;
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenCase[] = [
  {
    id: 'DD-01',
    collection: 'loans',
    operation: 'list',
    description: 'Unauthenticated user attempts to list loans',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-02',
    collection: 'loans',
    operation: 'create',
    description: 'Unverified email user attempts to create a loan',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'unverified_uid', name: 'Test Loan' }
  },
  {
    id: 'DD-03',
    collection: 'users',
    operation: 'get',
    description: 'User A attempts to read User B profile PII',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-04',
    collection: 'users',
    operation: 'list',
    description: 'Authenticated user attempts to list /users collection',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-05',
    collection: 'loans',
    operation: 'create',
    description: 'User A attempts to spoof userId as User B',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'user_b', name: 'Spoofed Loan' }
  },
  {
    id: 'DD-06',
    collection: 'loans',
    operation: 'update',
    description: 'User A attempts shadow update injecting ghost field role',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'admin', name: 'Updated' }
  },
  {
    id: 'DD-07',
    collection: 'emiPayments',
    operation: 'create',
    description: 'User A attempts to log EMI payment for User B loanId',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'user_a', loanId: 'loan_owned_by_b', amountPaid: 500 }
  },
  {
    id: 'DD-08',
    collection: 'loans',
    operation: 'update',
    description: 'User A attempts to mutate immutable createdAt or userId',
    expected: 'PERMISSION_DENIED',
    payload: { userId: 'user_b' }
  },
  {
    id: 'DD-09',
    collection: 'loans',
    operation: 'create',
    description: 'User A attempts to forge createdAt instead of serverTimestamp',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' }
  },
  {
    id: 'DD-10',
    collection: 'loans',
    operation: 'create',
    description: 'User A injects invalid characters or >128 char doc ID',
    expected: 'PERMISSION_DENIED'
  },
  {
    id: 'DD-11',
    collection: 'loanDocuments',
    operation: 'create',
    description: 'User A attempts oversized document upload exceeding 750KB limit',
    expected: 'PERMISSION_DENIED',
    payload: { fileSize: 5000000 }
  },
  {
    id: 'DD-12',
    collection: 'loans',
    operation: 'list',
    description: 'User A runs broad list query without where(userId == uid)',
    expected: 'PERMISSION_DENIED'
  }
];
