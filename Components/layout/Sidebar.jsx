import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LayoutDashboard, FileText, Megaphone, Trash2, Bell, LogOut, ShieldCheck, X, User, UserPlus } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';

const navItems = [
  { path: '/',              label: 'Dashboard',    icon: LayoutDashboard },
  { path: '/reports',       label: 'All Reports',  icon: FileText },
  { path: '/announcements', label: 'Announcements',icon: Megaphone },
  { path: '/trash',         label: 'Trash',        icon: Trash2 },
  { path: '/notifications', label: 'Notifications',icon: Bell },
];

const accountItems = [
  { path: '/profile',  label: 'My Profile',      icon: User },
  { path: '/register', label: 'Register Account', icon: UserPlus },
];

// Deep forest green sidebar palette
const S = {
  bg:          'hsl(150 55% 8%)',
  border:      'hsl(150 40% 14%)',
  labelColor:  'hsl(145 25% 38%)',
  inactiveNav: 'hsl(140 30% 52%)',
  activeBg:    'linear-gradient(90deg, hsl(145 65% 52% / 0.18), hsl(145 65% 52% / 0.06))',
  activeColor: 'hsl(145 65% 62%)',
  activeBorder:'hsl(145 65% 52%)',
  logoutColor: 'hsl(145 25% 38%)',
  subtitleColor:'hsl(145 50% 60%)',
};

export default function Sidebar({ open, onClose }) {
  const location = useLocation();
  const { logout } = useAuth();

  return (
    <>
      {open && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 lg:hidden" onClick={onClose} />
      )}
      <aside
        className={`
          fixed top-0 left-0 z-50 h-screen w-64 flex flex-col
          transition-transform duration-300 ease-in-out
          lg:translate-x-0 lg:static lg:z-auto
          ${open ? 'translate-x-0' : '-translate-x-full'}
        `}
        style={{ background: S.bg }}
      >
        {/* Logo / Brand */}
        <div className="flex items-center gap-3 px-5 py-5 border-b" style={{ borderColor: S.border }}>
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'linear-gradient(135deg, hsl(145 65% 32%), hsl(152 70% 22%))' }}
          >
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="text-sm font-bold tracking-tight text-white leading-tight">StreetAssist</h1>
            <p className="text-[10px] font-medium truncate" style={{ color: S.subtitleColor }}>
              Camarines Norte · Admin
            </p>
          </div>
          <button
            onClick={onClose}
            className="ml-auto lg:hidden text-white/40 hover:text-white transition-colors shrink-0"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Section label */}
        <div className="px-5 pt-5 pb-2">
          <p
            className="text-[10px] uppercase tracking-widest font-semibold"
            style={{ color: S.labelColor }}
          >
            Main Menu
          </p>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-3 space-y-0.5 overflow-y-auto pb-4">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path;
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150"
                style={
                  isActive
                    ? {
                        background: S.activeBg,
                        color: S.activeColor,
                        borderLeft: `2px solid ${S.activeBorder}`,
                      }
                    : {
                        color: S.inactiveNav,
                        borderLeft: '2px solid transparent',
                      }
                }
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.color = S.inactiveNav; }}
              >
                <item.icon className="h-4 w-4 shrink-0" />
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Divider + Logout */}
        <div className="px-3 pb-5 pt-2 border-t" style={{ borderColor: S.border }}>
          {/* Account section */}
          <p className="text-[10px] uppercase tracking-widest font-semibold px-3 pt-2 pb-1.5" style={{ color: S.labelColor }}>
            Account
          </p>
          {accountItems.map(({ path, label, icon: Icon }) => {
            const isActive = location.pathname === path;
            return (
              <Link
                key={path}
                to={path}
                onClick={onClose}
                className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 mb-0.5"
                style={
                  isActive
                    ? { background: S.activeBg, color: S.activeColor, borderLeft: `2px solid ${S.activeBorder}` }
                    : { color: S.inactiveNav, borderLeft: '2px solid transparent' }
                }
                onMouseEnter={e => { if (!isActive) e.currentTarget.style.color = '#fff'; }}
                onMouseLeave={e => { if (!isActive) e.currentTarget.style.color = S.inactiveNav; }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {label}
              </Link>
            );
          })}
          {/* Sign out */}
          <button
            onClick={logout}
            className="flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium w-full transition-all duration-150 hover:text-red-400 hover:bg-red-500/10 mt-0.5"
            style={{ color: S.logoutColor }}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            Sign Out
          </button>
        </div>
      </aside>
    </>
  );
}
