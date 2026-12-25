# Arise Security Specification (Phase 0 Security TDD)

## 1. Data Invariants

1. **Identity Isolation**: A hunter document `/hunters/{hunterId}` can only be read or mutated by the authenticated user whose `request.auth.uid == hunterId`, or by a verified administrator (`isAdmin()`). No hunter can list all hunters.
2. **Master Gate**: Monthly plans at `/hunters/{hunterId}/monthlyPlans/{planId}` require the parent `/hunters/{hunterId}` document to exist and belong to `request.auth.uid` (or `isAdmin()`).
3. **No Self-Assigned Admin Privileges**: A regular user can never create, update, or delete any document in `/admins/{adminUid}` or inject an `isAdmin`/`role` field into `/hunters/{hunterId}`.
4. **Username Ownership**: `/usernames/{usernameLower}` can only be created when the document does not already exist and `incoming().uid == request.auth.uid`.
5. **Temporal & Immutable Integrity**: `uid`, `createdAt`, and `hunterId` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
6. **Terminal State Locking**: Once a monthly plan's `status` becomes `'completed'`, non-admin users cannot overwrite or mutate it.
7. **Deployment Safety**: User documents cannot be deleted by non-admin clients; deployments never overwrite existing hunter profiles.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)

1. **Unauthenticated Hunter Read**: Anonymous/signed-out read on `/hunters/userA`.
2. **Cross-User Profile Read**: Authenticated `userB` reads `/hunters/userA`.
3. **Cross-User Profile List Scraping**: Authenticated `userB` runs `list` on `/hunters`.
4. **Shadow Field Injection (Ghost Field)**: `userA` updates `/hunters/userA` with extra key `{ isAdmin: true }`.
5. **Privilege Escalation to `/admins`**: Regular `userA` attempts `create` on `/admins/userA`.
6. **Email Spoofing Admin Bypass**: Authenticated user with `email: 'WWJD144000@gmail.com'` and `email_verified: false` attempts to read `/admins` or `/hunters/otherUser`.
7. **Identity Spoofing on Create**: `userA` tries to create `/hunters/userA` with `{ uid: 'userB' }`.
8. **Immutable Field Mutation**: `userA` tries to change `createdAt` or `uid` on update.
9. **ID Poisoning**: Creating a monthly plan with a 200-character or invalid-character `planId` (`../etc/passwd`).
10. **Value Poisoning / Bounds Overflow**: Updating `/hunters/userA` with `username: "x".repeat(500)` or `goals` array with 50 items or `age: -5`.
11. **Terminal Plan Tampering**: `userA` updates a `/hunters/userA/monthlyPlans/plan1` whose existing `status == 'completed'`.
12. **Client Timestamp Forgery**: `userA` creates or updates a hunter or monthly plan with a backdated `updatedAt` != `request.time`.
