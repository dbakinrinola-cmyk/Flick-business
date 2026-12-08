# Flick Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **PII Isolation**: Private user fields (`email`, `role`, `blockedUids`, privacy settings) live strictly in `/users/{userId}` and are readable only by the owner or verified admin. Public discovery uses `/profiles/{userId}` with no PII.
2. **Identity Integrity**: Every user-created resource (`videos`, `projects`, `comments`, `likes`, `saves`, `follows`, `connections`, `messages`, `opportunities`, `applications`, `reports`) must bind `authorId` / `ownerId` / `userId` / `requesterId` / `senderId` / `applicantId` / `reporterId` strictly to `request.auth.uid`.
3. **Immutability & Temporal Integrity**: `createdAt`, ownership IDs, and `isDemo` cannot be mutated post-creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Privilege Escalation Guard**: Users creating `/users/{userId}` cannot assign `role == 'admin'`, and `/profiles/{userId}` cannot self-assign `verified == true` or `status == 'suspended'`.
5. **Relational Integrity (Master Gate)**: Subcollections (`/videos/{videoId}/comments`, `/videos/{videoId}/likes`, `/conversations/{conversationId}/messages`, `/opportunities/{opportunityId}/applications`, `/communities/{communityId}/members`) verify parent existence and membership/participant constraints via `exists()` / `get()`.
6. **Terminal State Locking**: Reports (`resolved`/`dismissed`), applications (`accepted`/`declined`), and connections (`declined`) cannot be reopened by non-admins.
7. **Secure List Queries**: Every `allow list` rule evaluates `resource.data` directly so client-side scraping of drafts, private DMs, notifications, or PII fails at the rules layer.

## 2. The "Dirty Dozen" Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Self-Admin Escalation**: `setDoc('/users/attacker', { uid: 'attacker', role: 'admin', ... })` -> DENIED.
2. **Ghost Field Shadow Update**: `updateDoc('/profiles/u1', { headline: 'CEO', verified: true })` by non-admin -> DENIED.
3. **Spoofed Video Author**: `setDoc('/videos/v99', { authorId: 'victimUid', ... })` -> DENIED.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` creating `/videos/v2` -> DENIED.
5. **Email Spoof Admin Bypass**: `request.auth.token.email == 'adeolaoshoakinrinola555@gmail.com'` with `email_verified: false` reading `/reports` -> DENIED.
6. **Cross-User PII Read**: Non-owner authenticated user reading `/users/otherUid` -> DENIED.
7. **ID Poisoning**: Creating `/videos/${'x'.repeat(200)}` -> DENIED by `isValidId()`.
8. **Unbounded Array Resource Exhaustion**: Updating `/profiles/u1` with 500 `skills` strings -> DENIED.
9. **Spoofed Timestamp Backdate**: Creating `/videos/v3` with `createdAt: Timestamp(2020-01-01)` instead of `serverTimestamp()` -> DENIED.
10. **Non-Participant DM Snooping**: Listing `/conversations/c1/messages` by UID not in `conversation.participants` -> DENIED.
11. **Terminal State Tampering**: Applicant updating `/opportunities/o1/applications/a1` from `declined` back to `accepted` -> DENIED.
12. **Blanket Draft Scraping**: Listing `/videos` without `status == 'published'` filter as non-author -> DENIED.
