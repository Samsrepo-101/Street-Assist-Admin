import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../lib/AuthContext';
import { getUserById } from '../api/users.js';
import { updateUserProfile, updateAuthProfile } from '../api/auth.js';
import { uploadImageToCloudinary } from '../api/cloudinary.js';
import { toast } from 'sonner';
import { User, Camera, Loader2 } from 'lucide-react';
import { format } from 'date-fns';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatTs(ts) {
  if (!ts) return '—';
  try {
    const d = ts?.toDate ? ts.toDate() : new Date(ts);
    return format(d, 'MMM dd, yyyy · hh:mm a');
  } catch {
    return '—';
  }
}

function ReadOnlyField({ label, value }) {
  return (
    <div>
      <label className="block text-xs font-medium text-muted-foreground mb-1">{label}</label>
      <div className="w-full rounded border border-border bg-muted/40 px-3 py-2 text-sm text-foreground/70 select-all">
        {value || '—'}
      </div>
    </div>
  );
}

function FormField({ label, id, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground mb-1">
        {label}
      </label>
      <input
        id={id}
        className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
        {...props}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function Profile() {
  const { currentUser } = useAuth();
  const [userDoc, setUserDoc] = useState(null);
  const [displayName, setDisplayName] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef(null);

  // Load Firestore user document
  useEffect(() => {
    if (!currentUser?.uid) return;
    getUserById(currentUser.uid).then(doc => {
      if (doc) {
        setUserDoc(doc);
        setDisplayName(doc.displayName ?? '');
      }
    });
  }, [currentUser]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error('Display name cannot be empty');
      return;
    }
    setSaving(true);
    try {
      await updateAuthProfile(currentUser, { displayName: displayName.trim() });
      await updateUserProfile(currentUser.uid, { displayName: displayName.trim() });
      setUserDoc(prev => ({ ...prev, displayName: displayName.trim() }));
      toast.success('Profile updated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png'];
    if (!allowed.includes(file.type)) {
      toast.error('Only JPG and PNG images are supported');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image must be smaller than 5MB');
      return;
    }

    setUploading(true);
    setUploadProgress(0);
    try {
      const url = await uploadImageToCloudinary(file, pct => setUploadProgress(pct));
      await updateAuthProfile(currentUser, { photoURL: url });
      await updateUserProfile(currentUser.uid, { photoURL: url });
      setUserDoc(prev => ({ ...prev, photoURL: url }));
      toast.success('Profile photo updated');
    } catch (err) {
      console.error(err);
      toast.error('Failed to upload photo');
    } finally {
      setUploading(false);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (!userDoc) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const photoURL = userDoc.photoURL || currentUser?.photoURL || '';

  return (
    <div className="w-full space-y-5">
      {/* Page header */}
      <div>
        <h1 className="text-base font-semibold text-foreground">My Profile</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          View and update your account information
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

        {/* ── Left column: avatar + read-only info ── */}
        <div className="space-y-4">

          {/* Avatar card */}
          <div className="bg-white border border-border rounded-lg p-5">
            <div className="flex flex-col items-center gap-3">
              {/* Avatar */}
              <div className="relative">
                {photoURL ? (
                  <img
                    src={photoURL}
                    alt="Profile"
                    className="h-20 w-20 rounded-full object-cover border-2 border-border"
                  />
                ) : (
                  <div className="h-20 w-20 rounded-full bg-muted border-2 border-border flex items-center justify-center">
                    <User className="h-9 w-9 text-muted-foreground/50" />
                  </div>
                )}
                {/* Upload overlay */}
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="absolute bottom-0 right-0 h-7 w-7 rounded-full bg-primary text-white flex items-center justify-center border-2 border-white hover:bg-primary/90 transition-colors disabled:opacity-60"
                  title="Change photo"
                >
                  {uploading
                    ? <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    : <Camera className="h-3.5 w-3.5" />
                  }
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/jpg,image/png"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
              </div>

              <div className="text-center">
                <p className="text-sm font-semibold text-foreground">
                  {userDoc.displayName || 'Admin'}
                </p>
                <p className="text-xs text-muted-foreground">{userDoc.email}</p>
                {uploading && (
                  <p className="text-xs text-primary mt-1">Uploading {uploadProgress}%…</p>
                )}
              </div>
            </div>
          </div>

          {/* Account details (read-only) */}
          <div className="bg-white border border-border rounded-lg p-4 space-y-3">
            <h2 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border pb-2">
              Account Details
            </h2>
            <ReadOnlyField label="User ID" value={currentUser?.uid} />
            <ReadOnlyField label="Role" value={userDoc.role} />
            <ReadOnlyField label="Created" value={formatTs(userDoc.createdAt)} />
            <ReadOnlyField label="Last Sign-in" value={formatTs(userDoc.lastSignInAt)} />
          </div>
        </div>

        {/* ── Right column: editable form ── */}
        <div className="lg:col-span-2">
          <div className="bg-white border border-border rounded-lg p-5">
            <h2 className="text-sm font-semibold text-foreground mb-4 border-b border-border pb-3">
              Edit Profile
            </h2>

            <form onSubmit={handleSave} className="space-y-4">
              <FormField
                label="Display Name"
                id="displayName"
                type="text"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
                placeholder="Your full name"
                required
              />

              {/* Email — read-only (Firebase requires re-auth to change) */}
              <ReadOnlyField label="Email Address" value={userDoc.email} />
              <p className="text-xs text-muted-foreground -mt-2">
                Email changes require re-authentication. Contact your system administrator.
              </p>

              <div className="pt-2 flex items-center gap-3">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60"
                >
                  {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {saving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
