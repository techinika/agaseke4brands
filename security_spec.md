# Security Specification & Payload-First TDD (`brands.agaseke.me`)

## 1. Data Invariants
1. **Brand Tenant Isolation**: Every document under `/brands/{brandId}` and its subcollections (`campaigns`, `submissions`, `trackingLinks`, `applications`, `invites`, `paymentMethods`, `invoices`, `activityLog`, `private/profile`) belongs strictly to the verified brand owner (`ownerUid == request.auth.uid`) or a platform admin (`isAdmin()`).
2. **Existing Creators Collection Protection**: `/creators/{creatorId}` contains verified `agaseke.me` creator profiles without PII (`email`, `phone`, `address`). Verified brand users may read (`get`/`list`), and only the creator owner (`request.auth.uid == creatorId` via Google sign-in) or platform admin may create/update their creator doc.
3. **Immutable Audit & Invoices**: `/brands/{brandId}/invoices/{invoiceId}` and `/brands/{brandId}/activityLog/{eventId}` are append-only (`allow update, delete: if false` for non-admins).
4. **Submission Review State & Terminal Lock**: Brand owners may only update `status`, `reviewNote`, `reviewedAt`, and `updatedAt` on submissions; `creatorId`, `campaignId`, `brandId`, `ownerUid`, and `submittedAt` are immutable.
5. **Email Verification & Work Email Auth**: All standard Firestore writes require `request.auth != null && request.auth.token.email_verified == true`.
6. **Temporal Integrity**: `createdAt` and `updatedAt` timestamps on brand writes must equal `request.time`.

## 2. The "Dirty Dozen" Attack Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Write**: Creating `/brands/brand_1` with `request.auth == null`.
2. **Unverified Email Write**: Creating `/brands/brand_1` with `email_verified == false`.
3. **Owner UID Spoofing**: Creating `/brands/brand_1` where `ownerUid != request.auth.uid`.
4. **Ghost / Shadow Field Injection**: Creating a campaign with an unexpected field `isFeatured: true` or `adminOverride: true`.
5. **Cross-Tenant Subcollection Read**: User B calling `get` or `list` on `/brands/brand_A/invites` or `/brands/brand_A/private/profile`.
6. **PII Blanket Scrape**: User B listing `/brands` without `ownerUid == request.auth.uid`.
7. **ID Poisoning**: Creating `/brands/brand_1/campaigns/{longId}` where ID length > 128 or contains invalid characters (`../`).
8. **Type Poisoning on Update**: Updating a campaign `budget` from number `4000` to string `"4000"` or negative `-100`.
9. **Immutable Field Mutation**: Updating a campaign while changing `ownerUid` or `createdAt`.
10. **Audit Log Tampering**: Brand owner attempting `update` or `delete` on `/brands/brand_1/activityLog/act_1`.
11. **Invoice Tampering**: Brand owner attempting `update` or `delete` on `/brands/brand_1/invoices/inv_1`.
12. **Admin Privilege Escalation**: Brand user attempting to write `/admins/{uid}` or set `role: "admin"` on their profile.
13. **Brand Kit & Sender Handle Spoofing**: Updating `/brands/brand_1` with an invalid hex color (`"red"`) or header-injection/domain-spoofing `username` (`"support@evil.com"`).
