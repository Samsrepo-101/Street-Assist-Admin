# Requirements Document

## Introduction

The IntegAdmin dashboard is an existing React/Vite admin frontend originally built against the Base44 backend SDK. The goal of this feature is to replace all Base44 backend dependencies with Firebase (Authentication + Firestore) so the dashboard connects to the live Street Assist mobile app's Firestore database. No UI redesign is permitted; only the data layer changes. All Firestore collection names, document schemas, and security rules must remain untouched.

## Glossary

- **Dashboard**: The IntegAdmin React/Vite single-page application that admins use to manage Street Assist data.
- **Firebase_SDK**: The Firebase JavaScript Modular SDK v9+ (`firebase` npm package).
- **Auth_Module**: The `/api/auth.js` file responsible for all Firebase Authentication operations.
- **Firestore_Module**: The `/api/firebase.js` file that initialises the Firebase app and exports the Firestore instance.
- **Reports_Module**: The `/api/reports.js` file that encapsulates all Firestore operations on the `/reports` collection.
- **Announcements_Module**: The `/api/announcements.js` file that encapsulates all Firestore operations on the `/announcements` collection and its `comments` subcollection.
- **Notifications_Module**: The `/api/notifications.js` file that encapsulates all Firestore operations on the `/admin_notifications` collection.
- **Users_Module**: The `/api/users.js` file that encapsulates all Firestore operations on the `/users` collection.
- **Admin**: A user whose Firestore `/users/{uid}` document contains `role === "admin"`.
- **AuthContext**: The React context (`/lib/AuthContext.jsx`) that provides authentication state to the entire component tree.
- **ProtectedRoute**: A React component that redirects unauthenticated or non-admin users away from dashboard pages.
- **LoginPage**: The `/pages/Login.jsx` page that renders the email/password sign-in form.
- **Real-time Listener**: A Firestore `onSnapshot` subscription that pushes updates to the UI without manual refresh.
- **Environment_Variables**: Vite `VITE_FIREBASE_*` variables stored in `.env` and never hard-coded in source files.

---

## Requirements

### Requirement 1: Firebase SDK Initialisation

**User Story:** As a developer, I want a single, centralised Firebase initialisation module, so that all other API modules share one app instance and credentials are never duplicated or hard-coded.

#### Acceptance Criteria

1. THE Firestore_Module SHALL initialise the Firebase app using `initializeApp` from `firebase/app` with configuration values read exclusively from `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, and `VITE_FIREBASE_APP_ID` environment variables.
2. THE Firestore_Module SHALL export a single Firestore instance obtained via `getFirestore` from `firebase/firestore`.
3. THE Firestore_Module SHALL export a single Firebase Auth instance obtained via `getAuth` from `firebase/auth`.
4. IF any required environment variable is absent at runtime, THEN THE Firestore_Module SHALL throw an error with a descriptive message identifying the missing variable.
5. THE Dashboard SHALL NOT contain Firebase credentials in any committed source file.

---

### Requirement 2: Base44 Dependency Removal

**User Story:** As a developer, I want all Base44 SDK references removed from the project, so that the codebase has no dead dependencies and no accidental calls to the old backend.

#### Acceptance Criteria

1. THE Dashboard SHALL NOT import from `@base44/sdk` or `@/api/base44Client` in any file after the migration.
2. THE Dashboard SHALL NOT reference `base44.entities`, `base44.auth`, or `base44.integrations` anywhere in the codebase after the migration.
3. THE Firestore_Module SHALL replace `/api/base44Client.js` as the sole backend entry point.
4. WHEN the `firebase` npm package is installed, THE Dashboard SHALL use Firebase Modular SDK v9+ syntax (`import { ... } from 'firebase/...'`) exclusively.

---

### Requirement 3: Admin Authentication — Login

**User Story:** As an admin, I want to sign in with my email and password, so that I can access the dashboard securely.

#### Acceptance Criteria

1. THE LoginPage SHALL render an email input field, a password input field, and a submit button.
2. WHEN the admin submits valid credentials, THE Auth_Module SHALL call `signInWithEmailAndPassword` from `firebase/auth`.
3. WHEN sign-in succeeds, THE Auth_Module SHALL read the Firestore document at `/users/{uid}` to retrieve the user's `role` field.
4. IF the `role` field does not equal `"admin"`, THEN THE Auth_Module SHALL call `signOut` and THE Dashboard SHALL redirect the user to the LoginPage with an "Access denied" message.
5. IF `signInWithEmailAndPassword` throws an error, THEN THE LoginPage SHALL display a human-readable error message without exposing raw Firebase error codes.
6. THE LoginPage SHALL disable the submit button and show a loading indicator while authentication is in progress.

---

### Requirement 4: Admin Authentication — Session Persistence and Logout

**User Story:** As an admin, I want my session to persist across page refreshes and to be able to sign out, so that I do not have to log in repeatedly and can end my session securely.

#### Acceptance Criteria

1. THE AuthContext SHALL subscribe to `onAuthStateChanged` from `firebase/auth` on mount and unsubscribe on unmount.
2. WHILE a Firebase user session is active, THE AuthContext SHALL expose `currentUser` (the Firebase user object) and `isAdmin` (boolean) to all child components.
3. WHEN the page is refreshed, THE AuthContext SHALL restore the authenticated session without redirecting to the LoginPage, provided the Firebase session token is still valid.
4. WHEN the admin clicks "Sign Out", THE Auth_Module SHALL call `signOut` from `firebase/auth` and THE Dashboard SHALL redirect to the LoginPage.
5. THE AuthContext SHALL expose `isLoadingAuth` (boolean) that is `true` until the initial `onAuthStateChanged` callback fires, preventing a flash of the login page for already-authenticated admins.

---

### Requirement 5: Protected Routes

**User Story:** As a system, I want all dashboard pages to be accessible only to authenticated admins, so that unauthorised users cannot view or modify data.

#### Acceptance Criteria

1. THE ProtectedRoute SHALL redirect any unauthenticated user to `/login` before rendering the requested page.
2. THE ProtectedRoute SHALL redirect any authenticated user whose `role` is not `"admin"` to `/login` with an "Unauthorised" message.
3. WHILE `isLoadingAuth` is `true`, THE ProtectedRoute SHALL render a full-screen loading spinner instead of redirecting or rendering the page.
4. THE Dashboard SHALL wrap all routes except `/login` inside the ProtectedRoute component.

---

### Requirement 6: Real-time Reports Feed

**User Story:** As an admin, I want to see all incident reports update in real time, so that I can respond to new submissions without refreshing the page.

#### Acceptance Criteria

1. THE Reports_Module SHALL export a `subscribeToReports(callback)` function that attaches a Firestore `onSnapshot` listener to the `/reports` collection ordered by `timestamp` descending and calls `callback` with the updated array on every change.
2. THE Reports_Module SHALL export an `unsubscribeReports(unsubFn)` function that calls the unsubscribe function returned by `onSnapshot`.
3. WHEN a new document is added to `/reports`, THE Dashboard reports page SHALL display the new report without a manual page refresh.
4. THE Reports_Module SHALL map each Firestore document to a plain JavaScript object that includes `id` (document ID), `userId`, `category`, `description`, `status`, and `timestamp`.
5. IF the Firestore listener emits an error, THEN THE Reports_Module SHALL log the error and THE Dashboard SHALL display a non-blocking error toast.

---

### Requirement 7: Report Status Update

**User Story:** As an admin, I want to update the status of a report to "pending", "ongoing", or "resolved", so that field teams and reporters know the current state of each incident.

#### Acceptance Criteria

1. THE Reports_Module SHALL export an `updateReportStatus(reportId, newStatus)` function that calls `updateDoc` on `/reports/{reportId}` with only the `status` field.
2. WHEN `updateReportStatus` is called, THE Reports_Module SHALL accept only the values `"pending"`, `"ongoing"`, or `"resolved"` as `newStatus`.
3. IF `newStatus` is not one of the accepted values, THEN THE Reports_Module SHALL throw a `TypeError` with a descriptive message before making any Firestore call.
4. WHEN the status update succeeds, THE Dashboard SHALL reflect the new status immediately via the existing real-time listener without an additional fetch.
5. IF `updateDoc` throws an error, THEN THE Reports_Module SHALL re-throw the error and THE Dashboard SHALL display an error toast to the admin.

---

### Requirement 8: Real-time Announcements Feed

**User Story:** As an admin, I want to see all announcements update in real time, so that I always view the current list without manual refresh.

#### Acceptance Criteria

1. THE Announcements_Module SHALL export a `subscribeToAnnouncements(callback)` function that attaches a Firestore `onSnapshot` listener to the `/announcements` collection ordered by `timestamp` descending.
2. THE Announcements_Module SHALL map each document to a plain object including `id`, `title`, `content`, and `timestamp`.
3. WHEN a new announcement document is added to Firestore, THE Dashboard announcements page SHALL display it without a manual page refresh.
4. IF the Firestore listener emits an error, THEN THE Announcements_Module SHALL log the error and THE Dashboard SHALL display a non-blocking error toast.

---

### Requirement 9: Create Announcement

**User Story:** As an admin, I want to create a new announcement with a title and content, so that I can communicate updates to Street Assist app users.

#### Acceptance Criteria

1. THE Announcements_Module SHALL export a `createAnnouncement({ title, content })` function that calls `addDoc` on the `/announcements` collection with `title`, `content`, and a server-generated `timestamp` using `serverTimestamp()` from `firebase/firestore`.
2. WHEN `createAnnouncement` is called with an empty `title`, THE Announcements_Module SHALL throw a `TypeError` before making any Firestore call.
3. WHEN `createAnnouncement` is called with an empty `content`, THE Announcements_Module SHALL throw a `TypeError` before making any Firestore call.
4. WHEN the document is successfully created, THE Dashboard SHALL close the creation dialog and the new announcement SHALL appear in the real-time feed automatically.
5. IF `addDoc` throws an error, THEN THE Announcements_Module SHALL re-throw the error and THE Dashboard SHALL display an error toast.

---

### Requirement 10: Announcement Comments

**User Story:** As an admin, I want to view and post comments on announcements, so that I can add context or updates to existing announcements.

#### Acceptance Criteria

1. THE Announcements_Module SHALL export a `subscribeToComments(announcementId, callback)` function that attaches a Firestore `onSnapshot` listener to `/announcements/{announcementId}/comments` ordered by `timestamp` ascending.
2. THE Announcements_Module SHALL export a `postComment(announcementId, { userId, text })` function that calls `addDoc` on `/announcements/{announcementId}/comments` with `userId`, `text`, and a server-generated `timestamp`.
3. WHEN a new comment is added to the subcollection, THE Dashboard comments dialog SHALL display it without a manual refresh.
4. IF `announcementId` is absent or empty when calling `subscribeToComments` or `postComment`, THEN THE Announcements_Module SHALL throw a `TypeError` before making any Firestore call.

---

### Requirement 11: Real-time Admin Notifications Feed

**User Story:** As an admin, I want to see admin notifications update in real time, so that I am immediately aware of new activity requiring my attention.

#### Acceptance Criteria

1. THE Notifications_Module SHALL export a `subscribeToAdminNotifications(callback)` function that attaches a Firestore `onSnapshot` listener to the `/admin_notifications` collection ordered by `timestamp` descending.
2. THE Notifications_Module SHALL map each document to a plain object including `id`, `relatedReportId`, `message`, `isRead`, and `timestamp`.
3. WHEN a new document is added to `/admin_notifications`, THE Dashboard notifications page SHALL display it without a manual page refresh.
4. IF the Firestore listener emits an error, THEN THE Notifications_Module SHALL log the error and THE Dashboard SHALL display a non-blocking error toast.

---

### Requirement 12: Mark Admin Notification as Read

**User Story:** As an admin, I want to mark a notification as read, so that I can track which alerts I have already reviewed.

#### Acceptance Criteria

1. THE Notifications_Module SHALL export a `markNotificationRead(notificationId)` function that calls `updateDoc` on `/admin_notifications/{notificationId}` setting `isRead` to `true`.
2. WHEN `markNotificationRead` is called, THE Dashboard SHALL reflect the updated `isRead` state immediately via the existing real-time listener.
3. IF `updateDoc` throws an error, THEN THE Notifications_Module SHALL re-throw the error and THE Dashboard SHALL display an error toast.

---

### Requirement 13: API Module Structure

**User Story:** As a developer, I want all backend/data logic isolated in `/api` files, so that frontend components remain free of direct Firestore calls and the codebase is maintainable.

#### Acceptance Criteria

1. THE Dashboard SHALL contain the following files: `/api/firebase.js`, `/api/auth.js`, `/api/users.js`, `/api/reports.js`, `/api/announcements.js`, and `/api/notifications.js`.
2. THE Dashboard's page and component files SHALL import data functions exclusively from the `/api` modules and SHALL NOT call any Firebase SDK function directly.
3. THE Users_Module SHALL export a `getUserById(uid)` function that reads `/users/{uid}` and returns the document data including the `role` field.
4. IF a Firestore document does not exist when `getUserById` is called, THEN THE Users_Module SHALL return `null`.

---

### Requirement 14: UI Preservation

**User Story:** As a product owner, I want the existing UI components and styling to remain unchanged, so that the admin experience is not disrupted by the backend migration.

#### Acceptance Criteria

1. THE Dashboard SHALL preserve all existing Tailwind CSS class names and inline styles on every component after the migration.
2. THE Dashboard SHALL preserve all existing page routes (`/`, `/reports`, `/announcements`, `/trash`, `/notifications`) after the migration.
3. THE Dashboard SHALL preserve the existing sidebar navigation, top bar, and layout structure after the migration.
4. THE Dashboard SHALL NOT add, remove, or rename any visible UI element unless it is a new LoginPage element required by Requirement 3.
