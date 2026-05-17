import React from 'react';
import { Menu, Bell } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function TopBar({ onMenuClick, title, unreadCount = 0 }) {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-xl border-b border-border px-6 md:px-8 h-16 flex items-center justify-between shadow-sm">
      <div className="flex items-center gap-3">
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 rounded-xl hover:bg-muted transition-colors text-muted-foreground hover:text-foreground"
        >
          <Menu className="h-5 w-5" />
        </button>
        <div>
          <h2 className="text-base font-bold text-foreground tracking-tight">{title}</h2>
          <p className="text-xs text-muted-foreground hidden sm:block">
            Camarines Norte Community Safety Platform
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Link
          to="/notifications"
          className="relative h-9 w-9 flex items-center justify-center rounded-xl hover:bg-primary/10 transition-colors text-muted-foreground hover:text-primary"
        >
          <Bell className="h-5 w-5" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-destructive border-2 border-white" />
          )}
        </Link>
      </div>
    </header>
  );
}
