# Design Document — Firebase Integration

## Overview

This document describes the technical design for replacing the Base44 SDK backend with Firebase (Authentication + Firestore) in the IntegAdmin dashboard. The migration is a pure data-layer swap: every UI component, Tailwind class, route, and layout remains unchanged. The only files that change are the API modules, the auth context, the app router, and the pages that currently call `base44.entities.*`.

The existing app is a React 18 / Vite SPA using React Router v6, TanStack Query v5, and Tailwind CSS. After the migration, TanStack Query's polling-based `useQuery` calls are replaced with Firestore `onSnapshot` real-time listeners managed inside `useEffect` hooks. The `QueryClient` and `QueryClientProvider` are retained for any remaining client-side caching needs (e.g., the PDF export in Reports).

---

## Architecture

### High-level layer diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                        Browser (React SPA)                       │
│                                                                   │
│  ┌──────────────┐   ┌──────────────────────────────────────────┐ │
│  │  AuthContext  │   │              React Pages / Components     │ │
│  │  (Firebase    │   │  Dashboard · Reports · Announcements      │ │
│  │  onAuth-      │   │  Notifications · Trash · Login           │ │
│  │  StateChanged)│   └──────────────┬───────────────────────────┘ │
│  └──────┬────────┘                  │ import                       │
│         │ provides                  ▼                              │
│         │          ┌────────────────────────────────────────────┐ │
│         │          │              /api  modules                  │ │
│         │          │  auth.js · users.js · reports.js            │ │
│         │          │  announcements.js · notifications.js        │ │
│         │          └──────────────┬─────────────────────────────┘ │
│         │                         │ import { db, auth }           │
│         │                         ▼                               │
│         │          ┌────────────────────────────────────────────┐ │
│         └─────────►│           /api/firebase.js                  │ │
│                    │  initializeApp · getFirestore · getAuth     │ │
│                    └──────────────┬─────────────────────────────┘ │
└───────────────────────────────────┼─────────────────────────────┘
                                    │ HTTPS / WebSocket
                                    ▼
                    ┌───────────────────────────────┐
                    │         Firebase Cloud         │
                    │  Authentication  │  Firestore  │
                    └───────────────────────────────┘
```

### Key architectural decisions

**Singleton Firebase app** — `firebase.js` calls `initializeApp` once at module load time. All other modules import `db` and `auth` from this single file. This prevents "Firebase app already exists" errors and ensures all listeners share the same connection.

**Real-time listeners over polling** — The existing pages use `useQuery` with `refetchInterval`. After migration, each page that needs live data attaches an `onSnapshot` listener inside a `useEffect` and stores results in local `useState`. The listener's unsubscribe function is returned from `useEffect` for automatic cleanup on unmount.

**API module boundary** — No page or component file calls any Firebase SDK function directly. All Firestore and Auth calls are encapsulated in `/api` modules. This keeps components testable and makes a future backend swap straightforward.

**Environment variable validation at init time** — `firebase.js` validates all six `VITE_FIREBASE_*` variables before calling `initializeApp`. A missing variable throws immediately with a message that names the missing key, surfacing misconfiguration during development rather than at runtime.

**ProtectedRoute replaces Base44 auth guard** — The existing `AuthenticatedApp` component in `app.jsx` checks Base44 auth state. It is replaced with a `ProtectedRoute` component that reads `isLoadingAuth`, `currentUser`, and `isAdmin` from the new `AuthContext`.

---

## Components and Interfaces

### `/api/firebase.js` — NEW (replaces `/api/base44Client.js`)

Responsibilities: validate env vars, initialise Firebase app, export `db` and `auth`.

```js
// Public exports
export const db   // Firestore instance
export const auth // Firebase Auth instance
```

Validation logic runs synchronously at module load. If any of the six required `VITE_FIREBASE_*` keys is missing from `import.meta.env`, the module throws:

```
Error: Missing Firebase environment variable: VITE_FIREBASE_PROJECT_ID
```

---

### `/api/auth.js` — NEW

Responsibilities: sign-in with role check, sign-out.

```js
// Public exports
export async function signIn(email, password): Promise<void>
// Calls signInWithEmailAndPassword, then getUserById(uid).
// If role !== "admin", calls signOut and throws Error("Access denied").

export async function signOut(): Promise<void>
// Calls Firebase signOut(auth).
```

`signIn` does not return the user object — the caller (LoginPage) relies on `onAuthStateChanged` in `AuthContext` to update global state after sign-in succeeds.

---

### `/api/users.js` — NEW

Responsibilities: read a single user document.

```js
export async function getUserById(uid): Promise<object|null>
// Reads /users/{uid}. Returns document data (including role) or null if not found.
```

---

### `/api/reports.js` — NEW

Responsibilities: real-time reports feed, status update.

```js
export function subscribeToReports(callback): unsubscribeFn
// Attaches onSnapshot to /reports ordered by timestamp desc.
// Calls callback(mappedArray) on every change.
// Returns the Firestore unsubscribe function.

export async function updateReportStatus(reportId, newStatus): Promise<void>
// Validates newStatus ∈ {"pending","ongoing","resolved"}, then calls updateDoc.
// Throws TypeError for invalid status before any Firestore call.
```

Document mapping (Firestore doc → plain object):

| Firestore field | Mapped field      |
|-----------------|-------------------|
| doc.id          | id                |
| userId          | userId            |
| category        | category          |
| description     | description       |
| status          | status            |
| timestamp       | timestamp         |
| location_address| location_address  |
| latitude        | latitude          |
| longitude       | longitude         |
| reporter_name   | reporter_name     |
| reporter_email  | reporter_email    |
| admin_seen      | admin_seen        |
| admin_notes     | admin_notes       |
| deleted_at      | deleted_at        |
| report_id       | report_id         |

> The mapping preserves all fields the existing UI components reference so no component changes are needed beyond swapping the data source.

---

### `/api/announcements.js` — NEW

Responsibilities: real-time announcements feed, create announcement, comments subcollection.

```js
export function subscribeToAnnouncements(callback): unsubscribeFn
// Attaches onSnapshot to /announcements ordered by timestamp desc.

export async function createAnnouncement({ title, content, ...rest }): Promise<void>
// Validates title and content are non-empty, then calls addDoc with serverTimestamp().

export function subscribeToComments(announcementId, callback): unsubscribeFn
// Validates announcementId is non-empty, then attaches onSnapshot to
// /announcements/{announcementId}/comments ordered by timestamp asc.

export async function postComment(announcementId, { userId, text }): Promise<void>
// Validates announcementId is non-empty, then calls addDoc on the comments subcollection.
```

---

### `/api/notifications.js` — NEW

Responsibilities: real-time admin notifications feed, mark as read.

```js
export function subscribeToAdminNotifications(callback): unsubscribeFn
// Attaches onSnapshot to /admin_notifications ordered by timestamp desc.

export async function markNotificationRead(notificationId): Promise<void>
// Calls updateDoc on /admin_notifications/{notificationId} with { isRead: true }.
```

Document mapping:

| Firestore field  | Mapped field    |
|------------------|-----------------|
| doc.id           | id              |
| relatedReportId  | relatedReportId |
| message          | message         |
| isRead           | isRead          |
| timestamp        | timestamp       |
| title            | title           |
| type             | type            |

---

### `/lib/AuthContext.jsx` — REWRITE

The existing implementation polls Base44 for app public settings and user auth. The rewrite subscribes to Firebase `onAuthStateChanged`.

```js
// Context value shape
{
  currentUser,    // Firebase User object or null
  isAdmin,        // boolean — true when /users/{uid}.role === "admin"
  isLoadingAuth,  // boolean — true until first onAuthStateChanged fires
  logout,         // () => Promise<void>
}
```

Lifecycle:
1. On mount, call `onAuthStateChanged(auth, handler)`.
2. In `handler`: if `firebaseUser` is null, set `currentUser=null`, `isAdmin=false`, `isLoadingAuth=false`.
3. If `firebaseUser` is non-null, call `getUserById(firebaseUser.uid)`, set `isAdmin = userDoc?.role === "admin"`, set `currentUser = firebaseUser`, `isLoadingAuth=false`.
4. On unmount, call the unsubscribe function returned by `onAuthStateChanged`.

The `logout` function calls `signOut()` from `/api/auth.js` and navigates to `/login`.

---

### `/pages/Login.jsx` — NEW

A standalone page (not wrapped in `AdminLayout`) with:
- Email `<input>` (type="email")
- Password `<input>` (type="password")
- Submit `<button>` — disabled and shows spinner while `loading === true`
- Error message `<p>` — shown when `error` state is non-null, displaying a human-readable string (not raw Firebase error codes)

Firebase error code → human-readable message mapping:

| Firebase code                    | Displayed message                        |
|----------------------------------|------------------------------------------|
| auth/user-not-found              | No account found with that email.        |
| auth/wrong-password              | Incorrect password. Please try again.    |
| auth/invalid-email               | Please enter a valid email address.      |
| auth/too-many-requests           | Too many attempts. Please try again later.|
| auth/network-request-failed      | Network error. Check your connection.    |
| (any other)                      | Sign-in failed. Please try again.        |

On successful sign-in, `AuthContext` updates via `onAuthStateChanged` and `ProtectedRoute` redirects to `/`.

---

### `/src/app.jsx` — MODIFY

Changes:
1. Remove `UserNotRegisteredError` import and usage.
2. Remove `isLoadingPublicSettings` and `authError` from `useAuth()`.
3. Replace `AuthenticatedApp` logic with a `ProtectedRoute` component.
4. Add `/login` route pointing to `Login.jsx`.
5. Wrap all non-login routes inside `ProtectedRoute`.

New route structure:

```jsx
<Routes>
  <Route path="/login" element={<Login />} />
  <Route element={<ProtectedRoute />}>
    <Route element={<AdminLayout />}>
      <Route path="/"              element={<Dashboard />} />
      <Route path="/reports"       element={<Reports />} />
      <Route path="/announcements" element={<Announcements />} />
      <Route path="/trash"         element={<Trash />} />
      <Route path="/notifications" element={<Notifications />} />
    </Route>
  </Route>
  <Route path="*" element={<PageNotFound />} />
</Routes>
```

`ProtectedRoute` reads `{ isLoadingAuth, currentUser, isAdmin }` from `useAuth()`:
- `isLoadingAuth === true` → render full-screen spinner
- `!currentUser || !isAdmin` → `<Navigate to="/login" replace />`
- otherwise → `<Outlet />`

---

### Pages — MODIFY (data layer only)

Each page replaces its `useQuery` + `base44.entities.*` calls with a `useEffect` + `useState` pattern using the new `/api` modules. UI JSX, Tailwind classes, and component structure are untouched.

#### `Dashboard.jsx`

```js
// Before
const { data: reports } = useQuery({ queryFn: () => base44.entities.Report.filter(...) });

// After
const [reports, setReports] = useState([]);
useEffect(() => {
  const unsub = subscribeToReports(setReports);
  return unsub;
}, []);
```

Same pattern for announcements. The `StatCard` and `RecentReportsList` components receive the same prop shapes — no changes needed there.

#### `Reports.jsx`

Replace `useQuery` for reports with `subscribeToReports`. Replace `base44.entities.Report.update(id, { deleted_at: ... })` with a direct `updateDoc` call (or a thin `moveReportToTrash(id)` helper in `reports.js`). Replace `base44.entities.Report.update(id, { status, admin_notes })` in `ReportDetailDialog` with `updateReportStatus` + a separate `updateReportNotes` helper.

#### `Announcements.jsx`

Replace `useQuery` with `subscribeToAnnouncements`. Replace `base44.entities.Announcement.create(...)` in `AddAnnouncementDialog` with `createAnnouncement(...)`. Replace `base44.entities.Announcement.delete(...)` with `deleteDoc`. Replace `base44.entities.Announcement.update(...)` with `updateDoc`.

#### `Notification.jsx`

Replace `useQuery` with `subscribeToAdminNotifications`. Replace `base44.entities.AdminNotification.update(id, { is_read: true })` with `markNotificationRead(id)`. Replace `base44.entities.AdminNotification.delete(id)` with `deleteDoc`.

#### `Trash.jsx`

Replace `useQuery` with a `subscribeToReports` call filtered client-side to `r.deleted_at != null` (or a dedicated `subscribeToTrashedReports` helper). Replace restore/delete calls with `updateDoc` / `deleteDoc`.

#### `AdminLayout.jsx`

Replace the `useQuery` polling for unread notifications with `subscribeToAdminNotifications`, filtering client-side for `!n.isRead`.

---

### Components — MODIFY

#### `Components/layout/Sidebar.jsx`

Replace `base44.auth.logout()` with the `logout` function from `useAuth()`.

#### `Components/report/ReportDetailDialog.jsx`

Replace `base44.entities.Report.update(...)` with `updateReportStatus(report.id, status)` and a `updateReportMeta(reportId, { admin_notes, admin_seen })` helper from `reports.js`. Remove `useQueryClient` and `queryClient.invalidateQueries` — the real-time listener handles refresh automatically.

#### `Components/announcement/AddAnnouncementDialog.jsx`

Replace `base44.entities.Announcement.create(...)` with `createAnnouncement(...)`. Remove `base44.integrations.Core.UploadFile` — image upload via Firebase Storage is out of scope for this migration; the `image_url` field can be left as an optional direct URL input or the upload button can be hidden until Storage is integrated separately.

#### `Components/announcement/CommentsDialog.jsx`

Replace `useQuery` + `base44.entities.AnnouncementComment.*` with `subscribeToComments` / `postComment` from `announcements.js`. Remove `useQueryClient`.

---

## Data Models

### Firestore collections (read-only schema — must not be modified)

#### `/reports/{reportId}`
```
report_id        string
category         "Homeless Person" | "Stray Dog"
description      string
location_address string
latitude         number
longitude        number
status           "Pending" | "In Progress" | "Resolved"
image_url        string
reporter_name    string
reporter_email   string
admin_seen       boolean
deleted_at       string | null   (ISO-8601 or null)
admin_notes      string
userId           string          (UID of the reporter)
timestamp        Timestamp
```

#### `/announcements/{announcementId}`
```
title            string
category         "Homeless Person" | "Stray Dog"
subtitle         string
name             string
age              string
sex              "Male" | "Female" | "Unknown"
contact          string
incident_date    string
incident_time    string
location_address string
latitude         number
longitude        number
image_url        string
status           "Reported" | "Under Response" | "Assisted" | "Closed"
timestamp        Timestamp
```

#### `/announcements/{announcementId}/comments/{commentId}`
```
userId           string
text             string
timestamp        Timestamp
```

#### `/admin_notifications/{notificationId}`
```
title            string
message          string
isRead           boolean
type             "new_report" | "new_comment" | "status_update"
relatedReportId  string
timestamp        Timestamp
```

#### `/users/{uid}`
```
role             string   ("admin" | "user" | ...)
displayName      string
email            string
```

### Field name mapping (Base44 → Firestore)

Some field names differ between the Base44 entity schemas and the Firestore documents used by the mobile app. The API modules handle this translation so components continue to receive the same field names they already use.

| Component uses   | Firestore field  | Module that maps it        |
|------------------|------------------|----------------------------|
| `is_read`        | `isRead`         | notifications.js           |
| `created_date`   | `timestamp`      | reports.js, notifications.js|
| `reference_id`   | `relatedReportId`| notifications.js           |

---

## Data Flow Diagrams

### Auth flow

```
User visits protected route
        │
        ▼
  ProtectedRoute
  isLoadingAuth?
   ├─ true  → show spinner (wait)
   └─ false ─┐
             ▼
       currentUser && isAdmin?
        ├─ false → Navigate to /login
        └─ true  → render page
                        ▲
                        │ (already authenticated)
                        │
              AuthContext mounts
                        │
              onAuthStateChanged fires
                        │
              firebaseUser non-null?
               ├─ no  → currentUser=null, isAdmin=false
               └─ yes → getUserById(uid)
                              │
                         role==="admin"?
                          ├─ yes → isAdmin=true
                          └─ no  → isAdmin=false, signOut()

User visits /login
        │
        ▼
  LoginPage renders
        │
  Admin submits form
        │
  signIn(email, password)
        │
  signInWithEmailAndPassword
        │
  success? ─── no ──→ display human-readable error
        │
       yes
        │
  getUserById(uid)
        │
  role === "admin"?
   ├─ no  → signOut(), throw "Access denied" → LoginPage shows error
   └─ yes → onAuthStateChanged fires in AuthContext
                  │
            isAdmin=true, currentUser=user
                  │
            ProtectedRoute allows through
                  │
            Navigate to "/"
```

### Real-time listener lifecycle

```
Page mounts
    │
    ▼
useEffect(() => {
    │
    ├─ subscribeToReports(setReports)
    │       │
    │       └─ onSnapshot attached to /reports
    │               │
    │         Firestore pushes snapshot
    │               │
    │         callback(mappedDocs) called
    │               │
    │         setReports(mappedDocs)
    │               │
    │         React re-renders with new data
    │
    return unsubFn   ← cleanup
}, [])
    │
    ▼
Page unmounts
    │
useEffect cleanup runs
    │
unsubFn() called
    │
Firestore listener detached (no memory leak)
```

---

## Correctness Properties

*A property is a characteristic or behavior that should hold true across all valid executions of a system — essentially, a formal statement about what the system should do. Properties serve as the bridge between human-readable specifications and machine-verifiable correctness guarantees.*

### Property 1: Environment variable validation

*For any* subset of the six required `VITE_FIREBASE_*` environment variables where at least one is missing, calling the Firebase initialisation function SHALL throw an error whose message contains the name of at least one missing variable.

**Validates: Requirements 1.4**

---

### Property 2: AuthContext exposes correct user state

*For any* valid Firebase user object whose corresponding `/users/{uid}` document has `role === "admin"`, the `AuthContext` SHALL expose `currentUser` equal to that user object and `isAdmin === true`.

**Validates: Requirements 4.2**

---

### Property 3: Report subscriber mapping completeness

*For any* non-empty array of Firestore report document snapshots, `subscribeToReports` SHALL invoke the callback with an array of the same length where every element contains the fields `id`, `userId`, `category`, `description`, `status`, and `timestamp` with values matching the source document.

**Validates: Requirements 6.1, 6.4**

---

### Property 4: Report status validation

*For any* string that is not one of `"pending"`, `"ongoing"`, or `"resolved"`, calling `updateReportStatus` with that string as `newStatus` SHALL throw a `TypeError` and SHALL NOT make any Firestore call.

**Validates: Requirements 7.2, 7.3**

---

### Property 5: Announcement subscriber mapping completeness

*For any* non-empty array of Firestore announcement document snapshots, `subscribeToAnnouncements` SHALL invoke the callback with an array of the same length where every element contains the fields `id`, `title`, `content`, and `timestamp` with values matching the source document.

**Validates: Requirements 8.1, 8.2**

---

### Property 6: Announcement input validation

*For any* call to `createAnnouncement` where `title` or `content` is an empty string or a string composed entirely of whitespace, the function SHALL throw a `TypeError` and SHALL NOT make any Firestore call.

**Validates: Requirements 9.2, 9.3**

---

### Property 7: Comment subscriber mapping completeness

*For any* valid `announcementId` and non-empty array of Firestore comment document snapshots, `subscribeToComments` SHALL invoke the callback with an array of the same length where every element contains the fields `id`, `userId`, `text`, and `timestamp` with values matching the source document.

**Validates: Requirements 10.1**

---

### Property 8: Comment announcementId validation

*For any* falsy or empty `announcementId` value, calling either `subscribeToComments` or `postComment` with that value SHALL throw a `TypeError` and SHALL NOT make any Firestore call.

**Validates: Requirements 10.4**

---

### Property 9: Notification subscriber mapping completeness

*For any* non-empty array of Firestore admin notification document snapshots, `subscribeToAdminNotifications` SHALL invoke the callback with an array of the same length where every element contains the fields `id`, `relatedReportId`, `message`, `isRead`, and `timestamp` with values matching the source document.

**Validates: Requirements 11.1, 11.2**

---

## Error Handling

### Firebase initialisation errors
Thrown synchronously at module load. The Vite dev server will surface these immediately. In production, the app will fail to mount and show a blank screen — acceptable since misconfigured env vars are a deployment error, not a runtime error.

### Authentication errors
`signIn` catches Firebase auth errors and re-throws with human-readable messages. `LoginPage` catches these and sets local `error` state. No raw Firebase error codes are ever shown to the user.

### Firestore listener errors
Each `onSnapshot` call receives an error callback. On error: log to `console.error` and call `toast.error(...)` with a generic "Failed to load data" message. The listener is not automatically retried — the user can refresh the page.

### Firestore write errors
`updateReportStatus`, `createAnnouncement`, `postComment`, `markNotificationRead` all `await` their Firestore calls and let errors propagate. The calling component wraps the call in a try/catch and calls `toast.error(...)`.

### Role check failure
If `getUserById` returns `null` or a document without `role === "admin"` during sign-in, `signIn` calls `signOut` and throws `Error("Access denied")`. `LoginPage` displays "You do not have admin access."

---

## Testing Strategy

### Unit tests (Vitest + React Testing Library)

Focus on specific examples, edge cases, and error conditions:

- `firebase.js`: throws on missing env vars (each of the 6 keys individually)
- `auth.js`: calls `signInWithEmailAndPassword` with correct args; calls `signOut` on non-admin role
- `users.js`: returns `null` when document does not exist
- `reports.js`: `updateReportStatus` throws `TypeError` for invalid status; calls `updateDoc` for valid status
- `announcements.js`: `createAnnouncement` throws for empty title; throws for empty content; calls `addDoc` with `serverTimestamp()`
- `announcements.js`: `postComment` throws for empty `announcementId`
- `notifications.js`: `markNotificationRead` calls `updateDoc` with `{ isRead: true }`
- `AuthContext`: `isLoadingAuth` is `true` before `onAuthStateChanged` fires, `false` after
- `ProtectedRoute`: redirects to `/login` when `currentUser` is null; renders `<Outlet />` when `isAdmin` is true
- `LoginPage`: disables button during loading; shows human-readable error for each Firebase error code

### Property-based tests (fast-check)

Each property from the Correctness Properties section is implemented as a single property-based test with a minimum of 100 iterations. Tests use mocked Firebase SDK functions — no real Firestore calls.

Tag format: `// Feature: firebase-integration, Property N: <property text>`

| Property | fast-check generator | What varies |
|----------|---------------------|-------------|
| 1 | `fc.subarray` of the 6 env var keys, filtered to non-empty subsets | which vars are missing |
| 2 | `fc.record` generating Firebase user objects with arbitrary uid | user identity |
| 3 | `fc.array(fc.record(...))` of report document shapes | number of docs, field values |
| 4 | `fc.string()` filtered to exclude the 3 valid values | any invalid status string |
| 5 | `fc.array(fc.record(...))` of announcement document shapes | number of docs, field values |
| 6 | `fc.oneof(fc.constant(''), fc.stringOf(fc.constant(' ')))` for title and content | empty vs whitespace-only |
| 7 | `fc.array(fc.record(...))` of comment document shapes | number of docs, field values |
| 8 | `fc.oneof(fc.constant(''), fc.constant(null), fc.constant(undefined))` | falsy announcementId variants |
| 9 | `fc.array(fc.record(...))` of notification document shapes | number of docs, field values |

### Integration tests

Run against the Firebase Local Emulator Suite (`firebase emulators:start`):

- Full sign-in → role check → session persistence flow
- Real-time listener receives a document added to the emulated Firestore
- `updateReportStatus` write is reflected in the listener callback
- `markNotificationRead` sets `isRead: true` in the emulated collection

---

## File-by-File Change Summary

| File | Action | What changes |
|------|--------|-------------|
| `/api/base44Client.js` | **Delete** | Replaced entirely by `firebase.js` |
| `/api/firebase.js` | **Create** | Firebase app init, exports `db` and `auth` |
| `/api/auth.js` | **Create** | `signIn`, `signOut` with role check |
| `/api/users.js` | **Create** | `getUserById` |
| `/api/reports.js` | **Create** | `subscribeToReports`, `updateReportStatus`, `moveReportToTrash`, `updateReportMeta` |
| `/api/announcements.js` | **Create** | `subscribeToAnnouncements`, `createAnnouncement`, `subscribeToComments`, `postComment`, `deleteAnnouncement`, `updateAnnouncementStatus` |
| `/api/notifications.js` | **Create** | `subscribeToAdminNotifications`, `markNotificationRead`, `deleteNotification` |
| `/lib/AuthContext.jsx` | **Rewrite** | Remove Base44 logic; add `onAuthStateChanged` subscription; expose `currentUser`, `isAdmin`, `isLoadingAuth`, `logout` |
| `/pages/Login.jsx` | **Create** | Email/password form, error display, loading state |
| `/src/app.jsx` | **Modify** | Add `/login` route, add `ProtectedRoute`, remove `UserNotRegisteredError` and Base44 auth logic |
| `/pages/Dashboard.jsx` | **Modify** | Replace `useQuery`+`base44` with `useEffect`+`subscribeToReports`+`subscribeToAnnouncements` |
| `/pages/Reports.jsx` | **Modify** | Replace `useQuery`+`base44` with `useEffect`+`subscribeToReports`; replace write calls |
| `/pages/Announcements.jsx` | **Modify** | Replace `useQuery`+`base44` with `useEffect`+`subscribeToAnnouncements`; replace write calls |
| `/pages/Notification.jsx` | **Modify** | Replace `useQuery`+`base44` with `useEffect`+`subscribeToAdminNotifications`; replace write calls |
| `/pages/Trash.jsx` | **Modify** | Replace `useQuery`+`base44` with `useEffect`+`subscribeToReports` (filtered); replace write calls |
| `/Components/layout/AdminLayout.jsx` | **Modify** | Replace `useQuery` polling with `subscribeToAdminNotifications` |
| `/Components/layout/Sidebar.jsx` | **Modify** | Replace `base44.auth.logout()` with `logout()` from `useAuth()` |
| `/Components/report/ReportDetailDialog.jsx` | **Modify** | Replace `base44.entities.Report.update` with `updateReportStatus`+`updateReportMeta`; remove `useQueryClient` |
| `/Components/announcement/AddAnnouncementDialog.jsx` | **Modify** | Replace `base44.entities.Announcement.create` with `createAnnouncement`; remove file upload (deferred) |
| `/Components/announcement/CommentsDialog.jsx` | **Modify** | Replace `useQuery`+`base44` with `subscribeToComments`+`postComment`; remove `useQueryClient` |
| `.env` (not committed) | **Create** | Add all six `VITE_FIREBASE_*` variables |
| `.env.example` | **Create** | Document required env var keys with placeholder values |
