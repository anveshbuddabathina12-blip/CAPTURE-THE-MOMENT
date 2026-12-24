# Capturing Moments — Firestore Security Specification

## 1. Data Invariants & Master Source of Truth

1. **Authentication & Email Verification:**
   - Every write and every private read requires `request.auth != null` and `request.auth.token.email_verified == true`.
   - Default-deny catch-all (`match /{document=**} { allow read, write: if false; }`) sits at the top of the ruleset.
2. **PII Isolation (Split Collection Strategy):**
   - Private user contact details (`email`, `phone`) live exclusively in `/users/{userId}` and are readable only by the owning user (`request.auth.uid == userId`) or a verified admin (`isAdmin()`).
   - Safe public photographer profiles (no `email`, no `phone`) live in `/publicPhotographers/{photographerId}` and are readable publicly for the booking directory.
3. **Admin & RBAC Hardening:**
   - Admin authority is granted strictly when `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` OR when `request.auth.token.email_verified == true && request.auth.token.email == 'anvesh.buddabathina12@gmail.com'`.
   - Client SDK writes to `/admins/{adminId}` are unconditionally denied.
   - Users can never set or alter `isAdmin`, `canManageLoginHistory`, or change their own `role` after account creation.
4. **Booking Ownership, Payment Amount Integrity & Terminal State Locking:**
   - A booking at `/bookings/{bookingId}` can be created only by a verified user with `ownerId == request.auth.uid`, initial `status == 'Pending'`, and initial `paymentStatus == 'Unpaid'`.
   - Once a booking reaches a terminal status (`'Completed'` or `'Cancelled'`), non-admin updates are locked.
   - When submitting payment, `payment.amountInr` must equal `payment.expectedAmountInr`, both must be positive integers, and `payment.verificationStatus` must start at `'Pending Verification'`.
   - Only the assigned photographer (`existing().photographerId == request.auth.uid`) or a verified admin can verify or reject a submitted payment. Verifying requires `amountInr == expectedAmountInr`.
5. **Photo Metadata Only (1 MB Doc Limit):**
   - `/photos/{photoId}` stores metadata references only (title, eventTitle, category, captureDate, filename, contentType, sizeBytes, storageKey, deliveredBy, uploadedAt) — no raw base64 blobs or binary payloads.
6. **Login History Admin Isolation:**
   - Any verified signed-in user may create their own login history entry with `userId == request.auth.uid` and `timestamp == request.time`.
   - Reading, listing, updating, and deleting `/loginHistory/{eventId}` is strictly restricted to verified admin `anvesh.buddabathina12@gmail.com` (and updates are denied entirely to preserve audit integrity).
7. **Temporal & ID Integrity:**
   - All document IDs must satisfy `^[a-zA-Z0-9_\-]+$` and length `<= 128`.
   - All creation timestamps must equal `request.time`; all update timestamps must equal `request.time`.
   - Immutable fields (`ownerId`, `userId`, `createdAt`, `referenceCode`, `uploadedAt`, `timestamp`) cannot be changed after creation.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)

1. **Identity Spoofing on Booking Create:** Client with `uid: "alice"` creates `/bookings/bkg-1` with `{ ownerId: "bob", ... }`.
2. **Self-Assigned Admin on User Create:** Client creates `/users/alice` with `{ ..., isAdmin: true }`.
3. **Ghost / Shadow Field Update:** Client updates `/bookings/bkg-1` with an extra field `{ isVerified: true }`.
4. **Role Escalation on User Update:** Client updates `/users/alice` changing `role` from `"client"` to `"photographer"`.
5. **Email Spoofing on Login History List:** Unverified user (`email_verified: false`) with `email: "anvesh.buddabathina12@gmail.com"` lists `/loginHistory`.
6. **PII Blanket Read on Users:** Authenticated user `"bob"` reads `/users/alice` (contains `email`, `phone`).
7. **Query Trust Attack on Bookings:** User `"bob"` runs an unfiltered list query on `/bookings` expecting client-side filtering.
8. **Payment Amount Mismatch:** Client submits payment with `{ amountInr: 1, expectedAmountInr: 15000 }`.
9. **Client Self-Verifies Payment:** Booking owner updates `payment.verificationStatus` from `"Pending Verification"` to `"Verified"`.
10. **Terminal State Mutation:** Non-admin client modifies a booking whose `status` is already `"Completed"` or `"Cancelled"`.
11. **Resource / ID Poisoning:** Client creates `/bookings/` with a 500-character document ID or `eventTitle` exceeding maxLength (`> 160` chars).
12. **Timestamp Forgery:** Client creates `/loginHistory/evt-1` with a forged historical `timestamp` instead of `request.time`.
