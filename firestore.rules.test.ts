// Verification test specification for EXPLORE Firestore Rules
// Evaluates the Dirty Dozen payloads against firestore.rules constraints.
export interface RuleTestCase {
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_TESTS: RuleTestCase[] = [
  { name: 'Unauthenticated profile write', collection: '/users/u1', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Order ownerUid spoofing', collection: '/orders/ord_1', operation: 'create', expected: 'PERMISSION_DENIED', payload: { ownerUid: 'victim' } },
  { name: 'Self-admin escalation', collection: '/admins/attacker', operation: 'create', expected: 'PERMISSION_DENIED', payload: { role: 'super_admin' } },
  { name: 'Shadow field injection on user profile', collection: '/users/u1', operation: 'create', expected: 'PERMISSION_DENIED', payload: { isAdmin: true } },
  { name: 'Unverified admin email spoof', collection: '/store_settings/theme', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Cross-user PII private read', collection: '/users/victim/private/info', operation: 'get', expected: 'PERMISSION_DENIED' },
  { name: 'Unfiltered orders list scraping', collection: '/orders', operation: 'list', expected: 'PERMISSION_DENIED' },
  { name: 'Path ID poisoning (>128 chars)', collection: `/orders/${'a'.repeat(200)}`, operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Client timestamp forgery on order', collection: '/orders/ord_2', operation: 'create', expected: 'PERMISSION_DENIED' },
  { name: 'Order status shortcutting to paid/completed', collection: '/orders/ord_3', operation: 'create', expected: 'PERMISSION_DENIED', payload: { orderStatus: 'completed', paymentStatus: 'paid' } },
  { name: 'Terminal order state mutation by non-admin', collection: '/orders/ord_4', operation: 'update', expected: 'PERMISSION_DENIED' },
  { name: 'Type/size poisoning on displayName', collection: '/users/u1', operation: 'update', expected: 'PERMISSION_DENIED', payload: { displayName: 'x'.repeat(500) } },
];
