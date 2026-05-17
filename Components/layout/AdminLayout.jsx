import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { subscribeToAdminNotifications } from '../../api/notifications.js';
import Sidebar from './Sidebar';
import TopBar from './TopBar';

const pageTitles = {
  '/': 'Dashboard',
  '/reports': 'Reports Management',
  '/announcements': 'Announcements',
  '/trash': 'Trash',
  '/notifications': 'Notifications',
};

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const title = pageTitles[location.pathname] || 'StreetAssist Admin';

  const [notifications, setNotifications] = useState([]);

  useEffect(() => {
    const unsub = subscribeToAdminNotifications(setNotifications);
    return unsub;
  }, []);

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <TopBar
          onMenuClick={() => setSidebarOpen(true)}
          title={title}
          unreadCount={unreadCount}
        />
        {/* Full-width main content — no artificial max-width here, pages control their own width */}
        <main className="flex-1 overflow-y-auto p-6 md:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
