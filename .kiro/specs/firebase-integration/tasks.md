# Implementation Plan: Firebase Integration

## Overview

Replace all Base44 SDK backend dependencies with Firebase (Authentication + Firestore). The migration is a pure data-layer swap — every UI component, Tailwind class, route, and layout remains unchanged. New `/api` modules encapsulate all Firebase calls; pages replace `useQuery` + `base44.*` with `useEffect` + `onSnapshot` real-time listeners.

## Tasks

- [ ] 1. Install Firebase and configure environment variables
  - [ ] 1.1 Install the `firebase` npm package and create `.env.example`
    - Run `npm install firebase` to add the Firebase Modular SDK v9+ dependency
    - Create `.env.example` at the project root listing all six required keys: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID` with placeholder values
    - Ensure `.env` is listed in `.gitignore` so credentials are never committed
    - _Requirements: 1.1, 1.5_

- [ ] 2. Create `/api/firebase.js` — Firebase singleton initialisation
  - [ ] 2.1 Implement Firebase app init with env-var validation
    - Create `/api/firebase.js`
    - At module load time, iterate over all six `VITE_FIREBASE_*` keys; if any is missing from `import.meta.env`, throw `Error("Missing Firebase environment variable: <KEY_NAME>")`
    - Call `initializeApp` from `firebase/app` with the validated config object
    - Export `db` (from `getFirestore`) and `auth` (from `getAuth`)
    - _Requirements: 1.1, 1.2, 1.3, 1.4_

  - [ ]* 2.2 Write property test for env-var validation (Property 1)
    - **Property 1: Environment variable validation**
    - For any subset of the six required keys where at least one is missing, the module init SHALL throw an error whose message contains the name of at least one missing variable
    - Use `fc.subarray` of the 6 env var key names, filtered to non-empty subsets, to generate which vars are absent
    - Mock `import.meta.env` and assert the thrown error message contains the missing key name
    - **Validates: Requirements 1.4**

- [ ] 3. Create `/api/users.js` — User document reads
  - [ ] 3.1 Implement `getUserById`
    - Create `/api/users.js`
    - Export `async function getUserById(uid)` that reads `/users/{uid}` using `getDoc` from `firebase/firestore`
    - Return `docSnap.data()` (including `role`, `displayName`, `email`) if the document exists, or `null` if it does not
    - _Requirements: 13.3, 13.4_

- [ ] 4. Create `/api/auth.js` — Authentication with role check
  - [ ] 4.1 Implement `signIn` and `signOut`
    - Create `/api/auth.js`
    - Export `async function signIn(email, password)`: calls `signInWithEmailAndPassword(auth, email, password)`, then calls `getUserById(uid)`; if `role !== "admin"`, calls `signOut(auth)` and throws `Error("Access denied")`
    - Export `async function signOut()`: calls Firebase `signOut(auth)`
    - `signIn` does NOT return the user — callers rely on `onAuthStateChanged` in `AuthContext`
    - _Requirements: 3.2, 3.3, 3.4, 4.4_

- [ ] 5. Create `/api/reports.js` — Real-time reports feed and writes
  - [ ] 5.1 Implement `subscribeToReports` and document mapping
    - Create `/api/reports.js`
    - Export `function subscribeToReports(callback)`: attaches `onSnapshot` to `/reports` ordered by `timestamp` descending; maps each doc to a plain object with all fields listed in the design's mapping table (including `id`, `userId`, `category`, `description`, `status`, `timestamp`, `location_address`, `latitude`, `longitude`, `reporter_name`, `reporter_email`, `admin_seen`, `admin_notes`, `deleted_at`, `report_id`); calls `callback(mappedArray)` on every snapshot; returns the unsubscribe function
    - On snapshot error: call `console.error` and `toast.error("Failed to load reports")`
    - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5_

  - [ ]* 5.2 Write property test for report subscriber mapping (Property 3)
    - **Property 3: Report subscriber mapping completeness**
    - For any non-empty array of Firestore report document snapshots, `subscribeToReports` SHALL invoke the callback with an array of the same length where every element contains `id`, `userId`, `category`, `description`, `status`, and `timestamp` matching the source document
    - Use `fc.array(fc.record({...}), { minLength: 1 })` to generate arbitrary report document shapes
    - Mock `onSnapshot` to synchronously call the snapshot handler with generated docs
    - **Validates: Requirements 6.1, 6.4**

  - [ ] 5.3 Implement `updateReportStatus` with validation
    - Export `async function updateReportStatus(reportId, newStatus)`: validates `newStatus ∈ {"pending","ongoing","resolved"}`; if invalid, throws `TypeError("Invalid status: <newStatus>")` before any Firestore call; otherwise calls `updateDoc` on `/reports/{reportId}` with `{ status: newStatus }`
    - _Requirements: 7.1, 7.2, 7.3, 7.4, 7.5_

  - [ ]* 5.4 Write property test for report status validation (Property 4)
    - **Property 4: Report status validation**
    - For any string that is NOT one of `"pending"`, `"ongoing"`, or `"resolved"`, calling `updateReportStatus` SHALL throw a `TypeError` and SHALL NOT make any Firestore call
    - Use `fc.string()` filtered to exclude the 3 valid values
    - Mock `updateDoc` and assert it is never called when a `TypeError` is thrown
    - **Validates: Requirements 7.2, 7.3**

  - [ ] 5.5 Implement `updateReportMeta` and `moveReportToTrash` helpers
    - Export `async function updateReportMeta(reportId, fields)`: calls `updateDoc` on `/reports/{reportId}` with the provided `fields` object (used for `admin_notes`, `admin_seen`)
    - Export `async function moveReportToTrash(reportId)`: calls `updateDoc` on `/reports/{reportId}` with `{ deleted_at: new Date().toISOString() }`
    - _Requirements: 7.1, 7.5_

- [ ] 6. Create `/api/announcements.js` — Real-time announcements, comments, and writes
  - [ ] 6.1 Implement `subscribeToAnnouncements` and document mapping
    - Create `/api/announcements.js`
    - Export `function subscribeToAnnouncements(callback)`: attaches `onSnapshot` to `/announcements` ordered by `timestamp` descending; maps each doc to a plain object including `id`, `title`, `content`, `timestamp`, and all other announcement fields; calls `callback(mappedArray)` on every snapshot; returns the unsubscribe function
    - On snapshot error: call `console.error` and `toast.error("Failed to load announcements")`
    - _Requirements: 8.1, 8.2, 8.3, 8.4_

  - [ ]* 6.2 Write property test for announcement subscriber mapping (Property 5)
    - **Property 5: Announcement subscriber mapping completeness**
    - For any non-empty array of Firestore announcement document snapshots, `subscribeToAnnouncements` SHALL invoke the callback with an array of the same length where every element contains `id`, `title`, `content`, and `timestamp` matching the source document
    - Use `fc.array(fc.record({...}), { minLength: 1 })` to generate arbitrary announcement document shapes
    - Mock `onSnapshot` to synchronously call the snapshot handler with generated docs
    - **Validates: Requirements 8.1, 8.2**

  - [ ] 6.3 Implement `createAnnouncement` with validation
    - Export `async function createAnnouncement({ title, content, ...rest })`: validates `title` and `content` are non-empty and not whitespace-only; if either fails, throws `TypeError` before any Firestore call; otherwise calls `addDoc` on `/announcements` with `{ title, content, ...rest, timestamp: serverTimestamp() }`
    - _Requirements: 9.1, 9.2, 9.3, 9.4, 9.5_

  - [ ]* 6.4 Write property test for announcement input validation (Property 6)
    - **Property 6: Announcement input validation**
    - For any call to `createAnnouncement` where `title` or `content` is an empty string or whitespace-only, the function SHALL throw a `TypeError` and SHALL NOT make any Firestore call
    - Use `fc.oneof(fc.constant(''), fc.stringOf(fc.constant(' ')))` for title and content
    - Mock `addDoc` and assert it is never called when a `TypeError` is thrown
    - **Validates: Requirements 9.2, 9.3**

  - [ ] 6.5 Implement `subscribeToComments` and `postComment` with validation
    - Export `function subscribeToComments(announcementId, callback)`: validates `announcementId` is non-empty (throws `TypeError` if falsy/empty); attaches `onSnapshot` to `/announcements/{announcementId}/comments` ordered by `timestamp` ascending; maps each doc to `{ id, userId, text, timestamp }`; returns unsubscribe function
    - Export `async function postComment(announcementId, { userId, text })`: validates `announcementId` is non-empty (throws `TypeError` if falsy/empty); calls `addDoc` on the comments subcollection with `{ userId, text, timestamp: serverTimestamp() }`
    - _Requirements: 10.1, 10.2, 10.3, 10.4_

  - [ ]* 6.6 Write property test for comment subscriber mapping (Property 7)
    - **Property 7: Comment subscriber mapping completeness**
    - For any valid `announcementId` and non-empty array of Firestore comment document snapshots, `subscribeToComments` SHALL invoke the callback with an array of the same length where every element contains `id`, `userId`, `text`, and `timestamp` matching the source document
    - Use `fc.array(fc.record({...}), { minLength: 1 })` to generate arbitrary comment document shapes
    - **Validates: Requirements 10.1**

  - [ ]* 6.7 Write property test for comment announcementId validation (Property 8)
    - **Property 8: Comment announcementId validation**
    - For any falsy or empty `announcementId`, calling `subscribeToComments` or `postComment` SHALL throw a `TypeError` and SHALL NOT make any Firestore call
    - Use `fc.oneof(fc.constant(''), fc.constant(null), fc.constant(undefined))` for the announcementId
    - **Validates: Requirements 10.4**

  - [ ] 6.8 Implement `deleteAnnouncement` and `updateAnnouncementStatus` helpers
    - Export `async function deleteAnnouncement(announcementId)`: calls `deleteDoc` on `/announcements/{announcementId}`
    - Export `async function updateAnnouncementStatus(announcementId, status)`: calls `updateDoc` on `/announcements/{announcementId}` with `{ status }`
    - _Requirements: 13.1, 13.2_

- [ ] 7. Create `/api/notifications.js` — Real-time admin notifications and writes
  - [ ] 7.1 Implement `subscribeToAdminNotifications` and document mapping
    - Create `/api/notifications.js`
    - Export `function subscribeToAdminNotifications(callback)`: attaches `onSnapshot` to `/admin_notifications` ordered by `timestamp` descending; maps each doc to `{ id, relatedReportId, message, isRead, timestamp, title, type }`; calls `callback(mappedArray)` on every snapshot; returns the unsubscribe function
    - On snapshot error: call `console.error` and `toast.error("Failed to load notifications")`
    - _Requirements: 11.1, 11.2, 11.3, 11.4_

  - [ ]* 7.2 Write property test for notification subscriber mapping (Property 9)
    - **Property 9: Notification subscriber mapping completeness**
    - For any non-empty array of Firestore admin notification document snapshots, `subscribeToAdminNotifications` SHALL invoke the callback with an array of the same length where every element contains `id`, `relatedReportId`, `message`, `isRead`, and `timestamp` matching the source document
    - Use `fc.array(fc.record({...}), { minLength: 1 })` to generate arbitrary notification document shapes
    - Mock `onSnapshot` to synchronously call the snapshot handler with generated docs
    - **Validates: Requirements 11.1, 11.2**

  - [ ] 7.3 Implement `markNotificationRead` and `deleteNotification`
    - Export `async function markNotificationRead(notificationId)`: calls `updateDoc` on `/admin_notifications/{notificationId}` with `{ isRead: true }`
    - Export `async function deleteNotification(notificationId)`: calls `deleteDoc` on `/admin_notifications/{notificationId}`
    - _Requirements: 12.1, 12.2, 12.3_

- [ ] 8. Checkpoint — API modules complete
  - Ensure all `/api` module files exist and export the correct functions
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 9. Rewrite `/lib/AuthContext.jsx`
  - [ ] 9.1 Implement `onAuthStateChanged` subscription and context value
    - Rewrite `/lib/AuthContext.jsx` to remove all Base44 logic
    - On mount, call `onAuthStateChanged(auth, handler)` from `firebase/auth`; store the unsubscribe function and call it on unmount
    - In `handler`: if `firebaseUser` is null, set `currentUser=null`, `isAdmin=false`, `isLoadingAuth=false`; if non-null, call `getUserById(uid)`, set `isAdmin = userDoc?.role === "admin"`, `currentUser = firebaseUser`, `isLoadingAuth=false`
    - Expose `{ currentUser, isAdmin, isLoadingAuth, logout }` via context; `logout` calls `signOut()` from `/api/auth.js`
    - `isLoadingAuth` initialises to `true`
    - _Requirements: 4.1, 4.2, 4.3, 4.4, 4.5_

  - [ ]* 9.2 Write property test for AuthContext user state (Property 2)
    - **Property 2: AuthContext exposes correct user state**
    - For any valid Firebase user object whose `/users/{uid}` document has `role === "admin"`, the `AuthContext` SHALL expose `currentUser` equal to that user object and `isAdmin === true`
    - Use `fc.record({ uid: fc.string({ minLength: 1 }) })` to generate arbitrary Firebase user objects
    - Mock `onAuthStateChanged` to synchronously fire the handler with the generated user; mock `getUserById` to return `{ role: "admin" }`
    - **Validates: Requirements 4.2**

- [ ] 10. Create `/pages/Login.jsx`
  - [ ] 10.1 Implement email/password form with error handling and loading state
    - Create `/pages/Login.jsx` as a standalone page (not wrapped in `AdminLayout`)
    - Render an email `<input type="email">`, a password `<input type="password">`, and a submit `<button>`
    - On submit: set `loading=true`, call `signIn(email, password)` from `/api/auth.js`; on success, `AuthContext` + `ProtectedRoute` handle the redirect; on error, map Firebase error codes to human-readable messages and set `error` state
    - Firebase error code mapping: `auth/user-not-found` → "No account found with that email.", `auth/wrong-password` → "Incorrect password. Please try again.", `auth/invalid-email` → "Please enter a valid email address.", `auth/too-many-requests` → "Too many attempts. Please try again later.", `auth/network-request-failed` → "Network error. Check your connection.", any other → "Sign-in failed. Please try again."
    - Disable the submit button and show a spinner while `loading === true`
    - Show `<p>` with error message when `error` state is non-null
    - _Requirements: 3.1, 3.2, 3.4, 3.5, 3.6_

- [ ] 11. Modify `/src/app.jsx` — Add ProtectedRoute and `/login` route
  - [ ] 11.1 Replace Base44 auth guard with `ProtectedRoute` and add `/login` route
    - Remove `UserNotRegisteredError` import and usage
    - Remove `isLoadingPublicSettings` and `authError` from `useAuth()`
    - Remove `AuthenticatedApp` component and all Base44 auth logic
    - Add `import Login from '../pages/Login.jsx'`
    - Implement `ProtectedRoute` component: reads `{ isLoadingAuth, currentUser, isAdmin }` from `useAuth()`; if `isLoadingAuth` → render full-screen spinner; if `!currentUser || !isAdmin` → `<Navigate to="/login" replace />`; otherwise → `<Outlet />`
    - Restructure `<Routes>`: add `<Route path="/login" element={<Login />} />`; wrap all existing routes inside `<Route element={<ProtectedRoute />}>`
    - _Requirements: 5.1, 5.2, 5.3, 5.4_

- [ ] 12. Checkpoint — Auth and routing complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 13. Modify `/pages/Dashboard.jsx`
  - [ ] 13.1 Replace `useQuery` + `base44` with `useEffect` + real-time listeners
    - Remove `useQuery` import and all `base44.entities.*` calls
    - Add `useState` for `reports` (default `[]`) and `announcements` (default `[]`)
    - Add `useEffect` that calls `subscribeToReports(setReports)` and `subscribeToAnnouncements(setAnnouncements)`; return both unsubscribe functions from the effect cleanup
    - Pass `reports` and `announcements` to `StatCard` and `RecentReportsList` with the same prop shapes as before
    - _Requirements: 6.1, 6.3, 8.1, 8.3, 14.1, 14.2, 14.3, 14.4_

- [ ] 14. Modify `/pages/Reports.jsx`
  - [ ] 14.1 Replace `useQuery` + `base44` with `useEffect` + `subscribeToReports`; replace write calls
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.Report.*` calls
    - Add `useState` for `reports` (default `[]`)
    - Add `useEffect` that calls `subscribeToReports(setReports)`; return unsubscribe from cleanup
    - Replace `base44.entities.Report.update(id, { deleted_at: ... })` with `moveReportToTrash(id)` from `/api/reports.js`
    - Replace any remaining `base44` write calls with the appropriate `/api/reports.js` functions
    - _Requirements: 6.1, 6.3, 7.1, 14.1, 14.4_

- [ ] 15. Modify `/pages/Announcements.jsx`
  - [ ] 15.1 Replace `useQuery` + `base44` with `useEffect` + `subscribeToAnnouncements`; replace write calls
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.Announcement.*` calls
    - Add `useState` for `announcements` (default `[]`)
    - Add `useEffect` that calls `subscribeToAnnouncements(setAnnouncements)`; return unsubscribe from cleanup
    - Replace `base44.entities.Announcement.delete(id)` with `deleteAnnouncement(id)` from `/api/announcements.js`
    - Replace `base44.entities.Announcement.update(id, { status })` with `updateAnnouncementStatus(id, status)` from `/api/announcements.js`
    - _Requirements: 8.1, 8.3, 14.1, 14.4_

- [ ] 16. Modify `/pages/Notification.jsx`
  - [ ] 16.1 Replace `useQuery` + `base44` with `useEffect` + `subscribeToAdminNotifications`; replace write calls
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.AdminNotification.*` calls
    - Add `useState` for `notifications` (default `[]`)
    - Add `useEffect` that calls `subscribeToAdminNotifications(setNotifications)`; return unsubscribe from cleanup
    - Replace `base44.entities.AdminNotification.update(id, { is_read: true })` with `markNotificationRead(id)` from `/api/notifications.js`
    - Replace `base44.entities.AdminNotification.delete(id)` with `deleteNotification(id)` from `/api/notifications.js`
    - _Requirements: 11.1, 11.3, 12.1, 12.2, 14.1, 14.4_

- [ ] 17. Modify `/pages/Trash.jsx`
  - [ ] 17.1 Replace `useQuery` + `base44` with `useEffect` + filtered `subscribeToReports`; replace write calls
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.Report.*` calls
    - Add `useState` for `trashedReports` (default `[]`)
    - Add `useEffect` that calls `subscribeToReports(allReports => setTrashedReports(allReports.filter(r => r.deleted_at != null)))`; return unsubscribe from cleanup
    - Replace restore call (`deleted_at: null`) with `updateReportMeta(id, { deleted_at: null })` from `/api/reports.js`
    - Replace permanent delete with `deleteDoc` on `/reports/{id}` (import `deleteDoc`, `doc` from `firebase/firestore` and `db` from `/api/firebase.js`)
    - _Requirements: 6.1, 6.3, 14.1, 14.4_

- [ ] 18. Checkpoint — Pages complete
  - Ensure all tests pass, ask the user if questions arise.

- [ ] 19. Modify `/Components/layout/AdminLayout.jsx`
  - [ ] 19.1 Replace `useQuery` polling with `subscribeToAdminNotifications`
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.AdminNotification.*` polling calls
    - Add `useState` for `notifications` (default `[]`)
    - Add `useEffect` that calls `subscribeToAdminNotifications(setNotifications)`; return unsubscribe from cleanup
    - Derive unread count client-side: `notifications.filter(n => !n.isRead).length`
    - _Requirements: 11.1, 11.3, 14.3_

- [ ] 20. Modify `/Components/layout/Sidebar.jsx`
  - [ ] 20.1 Replace `base44.auth.logout()` with `logout` from `useAuth()`
    - Import `useAuth` from `/lib/AuthContext.jsx`
    - Destructure `logout` from `useAuth()`
    - Replace `base44.auth.logout()` call with `logout()`
    - _Requirements: 2.1, 2.2, 4.4_

- [ ] 21. Modify `/Components/report/ReportDetailDialog.jsx`
  - [ ] 21.1 Replace `base44.entities.Report.update` with `updateReportStatus` + `updateReportMeta`; remove `useQueryClient`
    - Remove `useQueryClient`, `queryClient.invalidateQueries`, and all `base44.entities.Report.*` calls
    - Import `updateReportStatus` and `updateReportMeta` from `/api/reports.js`
    - Replace status update call with `updateReportStatus(report.id, newStatus)`
    - Replace notes/seen update call with `updateReportMeta(report.id, { admin_notes, admin_seen })`
    - Wrap calls in try/catch; call `toast.error(...)` on failure
    - _Requirements: 7.1, 7.4, 7.5, 14.1, 14.4_

- [ ] 22. Modify `/Components/announcement/AddAnnouncementDialog.jsx`
  - [ ] 22.1 Replace `base44.entities.Announcement.create` with `createAnnouncement`; remove file upload
    - Remove all `base44.entities.Announcement.create` and `base44.integrations.Core.UploadFile` calls
    - Import `createAnnouncement` from `/api/announcements.js`
    - Replace create call with `createAnnouncement({ title, content, ...otherFields })`
    - Hide or remove the image upload button (Firebase Storage integration is out of scope); the `image_url` field can remain as an optional direct URL text input
    - Wrap call in try/catch; call `toast.error(...)` on failure
    - _Requirements: 9.1, 9.4, 9.5, 14.1, 14.4_

- [ ] 23. Modify `/Components/announcement/CommentsDialog.jsx`
  - [ ] 23.1 Replace `useQuery` + `base44` with `subscribeToComments` + `postComment`; remove `useQueryClient`
    - Remove `useQuery`, `useQueryClient`, and all `base44.entities.AnnouncementComment.*` calls
    - Import `subscribeToComments` and `postComment` from `/api/announcements.js`
    - Add `useState` for `comments` (default `[]`)
    - Add `useEffect` that calls `subscribeToComments(announcementId, setComments)` when `announcementId` is truthy; return unsubscribe from cleanup; re-run when `announcementId` changes
    - Replace comment submit with `postComment(announcementId, { userId: currentUser.uid, text })`
    - Wrap calls in try/catch; call `toast.error(...)` on failure
    - _Requirements: 10.1, 10.2, 10.3, 14.1, 14.4_

- [ ] 24. Delete `/api/base44Client.js` and remove all remaining Base44 imports
  - [ ] 24.1 Delete `base44Client.js` and audit for any remaining Base44 references
    - Delete `/api/base44Client.js`
    - Search the entire codebase for `base44`, `@base44/sdk`, and `base44Client` imports; remove any that remain
    - Verify no file imports from `@base44/sdk` or `/api/base44Client`
    - _Requirements: 2.1, 2.2, 2.3_

- [ ] 25. Final checkpoint — Verify build passes
  - Run `npm run build` (or `vite build`) and confirm it exits with no errors
  - Fix any TypeScript/ESLint errors or missing import paths surfaced by the build
  - Ensure all tests pass, ask the user if questions arise.

## Notes

- Tasks marked with `*` are optional and can be skipped for faster MVP
- Each task references specific requirements for traceability
- Checkpoints ensure incremental validation at logical boundaries
- Property tests validate universal correctness properties using `fast-check`; unit tests validate specific examples and edge cases
- The real-time listener pattern (`useEffect` + `onSnapshot` + cleanup) is used consistently across all pages — no `useQuery` refetch intervals remain after migration
- `QueryClientProvider` is retained in `main.jsx` for any remaining client-side caching needs (e.g., PDF export in Reports)
- Image upload via Firebase Storage is explicitly out of scope; the upload button in `AddAnnouncementDialog` should be hidden until Storage is integrated separately

## Task Dependency Graph

```json
{
  "waves": [
    { "id": 0, "tasks": ["1.1"] },
    { "id": 1, "tasks": ["2.1"] },
    { "id": 2, "tasks": ["2.2", "3.1"] },
    { "id": 3, "tasks": ["4.1", "7.1"] },
    { "id": 4, "tasks": ["5.1", "6.1", "7.2", "7.3", "9.1"] },
    { "id": 5, "tasks": ["5.2", "5.3", "6.3", "6.5", "6.8", "9.2", "10.1"] },
    { "id": 6, "tasks": ["5.4", "5.5", "6.2", "6.4", "6.6", "6.7", "11.1"] },
    { "id": 7, "tasks": ["13.1", "14.1", "15.1", "16.1", "17.1", "19.1", "20.1", "21.1", "22.1", "23.1"] },
    { "id": 8, "tasks": ["24.1"] },
    { "id": 9, "tasks": ["25.1"] }
  ]
}
```
