import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { registerUser } from '../api/auth.js';
import { toast } from 'sonner';
import { Loader2, UserPlus } from 'lucide-react';

// ---------------------------------------------------------------------------
// Error code → human-readable message
// ---------------------------------------------------------------------------
function getFirebaseError(err) {
  switch (err?.code) {
    case 'auth/email-already-in-use':
      return 'An account with this email already exists.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/weak-password':
      return 'Password must be at least 6 characters.';
    case 'auth/network-request-failed':
      return 'Network error. Check your connection.';
    default:
      return err?.message || 'Registration failed. Please try again.';
  }
}

function FormField({ label, id, required, ...props }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-muted-foreground mb-1">
        {label}{required && <span className="text-destructive ml-0.5">*</span>}
      </label>
      <input
        id={id}
        required={required}
        className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
        {...props}
      />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
export default function Register() {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    displayName: '',
    email: '',
    password: '',
    confirmPassword: '',
    role: 'staff',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const update = (field, value) => setForm(p => ({ ...p, [field]: value }));

  const validate = () => {
    if (!form.displayName.trim()) return 'Display name is required.';
    if (!form.email.trim()) return 'Email is required.';
    if (form.password.length < 6) return 'Password must be at least 6 characters.';
    if (form.password !== form.confirmPassword) return 'Passwords do not match.';
    return null;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const validationError = validate();
    if (validationError) {
      setError(validationError);
      return;
    }

    setLoading(true);
    try {
      await registerUser({
        displayName: form.displayName.trim(),
        email: form.email.trim(),
        password: form.password,
        role: form.role,
      });
      toast.success(`Account created for ${form.displayName.trim()}`);
      navigate('/');
    } catch (err) {
      console.error('[Register]', err);
      setError(getFirebaseError(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-5">
      {/* Page header */}
      <div>
        <h1 className="text-base font-semibold text-foreground">Register New Account</h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          Create a new admin or staff account for the StreetAssist dashboard
        </p>
      </div>

      <div className="max-w-lg">
        <div className="bg-white border border-border rounded-lg p-5">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-border">
            <UserPlus className="h-4 w-4 text-primary" />
            <h2 className="text-sm font-semibold text-foreground">Account Information</h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <FormField
              label="Full Name"
              id="displayName"
              type="text"
              value={form.displayName}
              onChange={e => update('displayName', e.target.value)}
              placeholder="e.g. Juan dela Cruz"
              required
            />

            <FormField
              label="Email Address"
              id="email"
              type="email"
              value={form.email}
              onChange={e => update('email', e.target.value)}
              placeholder="e.g. juan@lgu.gov.ph"
              required
            />

            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Password"
                id="password"
                type="password"
                value={form.password}
                onChange={e => update('password', e.target.value)}
                placeholder="Min. 6 characters"
                required
              />
              <FormField
                label="Confirm Password"
                id="confirmPassword"
                type="password"
                value={form.confirmPassword}
                onChange={e => update('confirmPassword', e.target.value)}
                placeholder="Repeat password"
                required
              />
            </div>

            {/* Role */}
            <div>
              <label htmlFor="role" className="block text-xs font-medium text-muted-foreground mb-1">
                Role <span className="text-destructive">*</span>
              </label>
              <select
                id="role"
                value={form.role}
                onChange={e => update('role', e.target.value)}
                className="w-full rounded border border-border bg-white px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
              >
                <option value="admin">Admin</option>
                <option value="staff">Staff</option>
              </select>
            </div>

            {/* Error */}
            {error && (
              <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            {/* Actions */}
            <div className="pt-1 flex items-center gap-3">
              <button
                type="submit"
                disabled={loading}
                className="inline-flex items-center gap-2 px-4 py-2 rounded bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors disabled:opacity-60"
              >
                {loading && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {loading ? 'Creating account…' : 'Create Account'}
              </button>
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="px-4 py-2 rounded border border-border bg-white text-sm text-foreground hover:bg-muted transition-colors"
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
