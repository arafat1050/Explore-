# EXPLORE Firestore Security Specification (Phase 0 TDD)

## Data Invariants
1. A `UserPublicProfile` at `/users/{userId}` can only be created/updated by `request.auth.uid == userId` with verified email (`email_verified == true`), cannot carry PII fields (`email`, `phone`, `address`), and cannot alter `createdAt` or `loyaltyPoints` after creation (except by admin).
2. A `UserPrivateInfo` at `/users/{userId}/private/info` is isolated PII readable and writable ONLY by the owning verified user (`userId`) or a verified admin.
3. `/admins/{adminId}` cannot be self-created or modified by non-admin users; only the bootstrapped super-admin (`mohammedarafathossain360@gmail.com` with `email_verified == true`) or existing admins can manage it.
4. Catalog collections (`/store_categories`, `/store_products`, `/store_settings`) are publicly readable only when valid, and writable ONLY by verified admins.
5. An order at `/orders/{orderId}` can only be created by a verified signed-in owner (`ownerUid == request.auth.uid`) in initial `'pending'` status with server timestamp (`createdAt == request.time && updatedAt == request.time`), cannot be read or listed by other non-admin users, and cannot be updated once `orderStatus` reaches terminal state (`completed` or `cancelled`) except by a verified admin.

## Dirty Dozen Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Creating `/users/abc` with `request.auth == null`.
2. **Identity Spoofing**: Creating `/orders/ord1` with `ownerUid: "victim_uid"` while authenticated as `attacker_uid`.
3. **Self-Privilege Escalation**: Creating `/admins/attacker_uid` as a normal user.
4. **Ghost / Shadow Field Injection**: Creating `/users/u1` with an extra `isAdmin: true` field.
5. **Email Spoofing**: Accessing admin resources with `email: "mohammedarafathossain360@gmail.com"` when `email_verified == false`.
6. **PII Blanket Read**: Reading `/users/victim/private/info` as another signed-in user.
7. **Unscoped List Scraping**: Listing `/orders` without `ownerUid == request.auth.uid` (non-admin).
8. **ID Poisoning**: Creating `/orders/` with a 500-character document ID containing invalid characters (`../bad`).
9. **Client Timestamp Forgery**: Creating `/orders/ord1` with a backdated client timestamp instead of `request.time`.
10. **Status Shortcutting**: Creating `/orders/ord1` directly with `orderStatus: "completed"` and `paymentStatus: "paid"`.
11. **Terminal State Tampering**: Non-admin updating `/orders/ord1` after `orderStatus` is `"completed"`.
12. **Value / Type Poisoning**: Updating `/users/u1` with `displayName: 12345` or a 5,000-character string.
