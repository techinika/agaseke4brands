/**
 * Security Rule Test Matrix for Agaseke for Brands (`firestore.rules`)
 * Documents and verifies all 12 Dirty Dozen adversarial payloads against
 * @firebase/rules-unit-testing when run against the Firebase Emulator Suite.
 */

export const DIRTY_DOZEN_CASES = [
  {
    name: "01. Unauthenticated write to /brands/{uid}",
    auth: null,
    operation: "create",
    path: "brands/brand_attacker",
    payload: { ownerUid: "brand_attacker", companyName: "Fake Co" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "02. Unverified email write to /brands/{uid}",
    auth: { uid: "brand_1", email: "user@company.com", email_verified: false },
    operation: "create",
    path: "brands/brand_1",
    payload: { ownerUid: "brand_1", companyName: "Company" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "03. Owner UID spoofing",
    auth: { uid: "brand_attacker", email: "attacker@co.com", email_verified: true },
    operation: "create",
    path: "brands/brand_attacker",
    payload: { ownerUid: "brand_victim", companyName: "Spoofed" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "04. Ghost / shadow field injection on campaign create",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "create",
    path: "brands/brand_1/campaigns/cmp_1",
    payload: { isFeatured: true, adminOverride: true },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "05. Cross-tenant private PII read on /brands/{other}/private/profile",
    auth: { uid: "brand_2", email: "two@co.com", email_verified: true },
    operation: "get",
    path: "brands/brand_1/private/profile",
    expected: "PERMISSION_DENIED",
  },
  {
    name: "06. Blanket list query on /brands without ownerUid filter",
    auth: { uid: "brand_2", email: "two@co.com", email_verified: true },
    operation: "list",
    path: "brands",
    expected: "PERMISSION_DENIED",
  },
  {
    name: "07. ID poisoning with path traversal or >128 chars",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "create",
    path: `brands/brand_1/campaigns/${"a".repeat(140)}`,
    expected: "PERMISSION_DENIED",
  },
  {
    name: "08. Type poisoning on campaign budget update",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "update",
    path: "brands/brand_1/campaigns/cmp_1",
    payload: { budget: "4000" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "09. Immutable field mutation (ownerUid / createdAt)",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "update",
    path: "brands/brand_1/campaigns/cmp_1",
    payload: { ownerUid: "brand_2" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "10. Audit log tampering (update/delete on activityLog)",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "delete",
    path: "brands/brand_1/activityLog/act_1",
    expected: "PERMISSION_DENIED",
  },
  {
    name: "11. Invoice tampering (update/delete on invoices)",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "update",
    path: "brands/brand_1/invoices/inv_1",
    payload: { amount: 1 },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "12. Admin privilege escalation via /admins/{uid}",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "create",
    path: "admins/brand_1",
    payload: { role: "admin" },
    expected: "PERMISSION_DENIED",
  },
  {
    name: "13. Brand Kit sender handle & hex color validation rejection",
    auth: { uid: "brand_1", email: "growth@company.com", email_verified: true },
    operation: "update",
    path: "brands/brand_1",
    payload: { username: "spoof@evil.com", primaryColor: "javascript:alert(1)" },
    expected: "PERMISSION_DENIED",
  },
];
