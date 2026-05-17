import React, { useState, useEffect } from 'react';
import { subscribeToAdminNotifications, markNotificationRead, deleteNotification } from '../api/notifications.js';
import { Button } from '@/components/ui/button';
import { Trash2, FileText, MessageCircle, RefreshCw, Bell, CheckCheck } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { Skeleton } from '@/components/ui/skeleton';

const typeConfig = {
  new_report: { icon: FileText, color: 'bg-primary/10 text-primary', label: 'New Report' },
  new_comment: { icon: MessageCircle, color: 'bg-emerald-50 text-emerald-700', label: 'Comment' },
  status_update: { icon: RefreshCw, color: 'bg-amber-50 text-amber-600', label: 'Status Update' },
};

export default function Notifications() {
  const [notifications, setNotifications] = useState([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeToAdminNotifications((data) => {
      setNotifications(data);
      setIsLoading(false);
    });
    return unsub;
  }, []);

  const markAsRead = async (notif) => {
    if (notif.isRead) return;
    try {
      await markNotificationRead(notif.id);
    } catch (err) {
      toast.error('Failed to mark as read');
    }
  };

  const markAllRead = async () => {
    const unread = notifications.filter(n => !n.isRead);
    try {
      for (const n of unread) {
        await markNotificationRead(n.id);
      }
      toast.success('All marked as read');
    } catch (err) {
      toast.error('Failed to mark all as read');
    }
  };

  const deleteNotif = async (notif) => {
    try {
      await deleteNotification(notif.id);
      toast.success('Notification deleted');
    } catch (err) {
      toast.error('Failed to delete notification');
    }
  };

  if (isLoading) {
    return <div className="space-y-2 w-full">{[1,2,3].map(i => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div>;
  }

  const unreadCount = notifications.filter(n => !n.isRead).length;

  return (
    <div className="space-y-4 w-full">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          {unreadCount > 0 && (
            <span className="text-xs font-semibold bg-primary/10 text-primary px-3 py-1.5 rounded-full">
              {unreadCount} unread
            </span>
          )}
        </div>
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={markAllRead} className="text-xs h-8">
            <CheckCheck className="h-3.5 w-3.5 mr-1.5" /> Mark all read
          </Button>
        )}
      </div>

      <div className="bg-white rounded-2xl shadow-sm border border-border overflow-hidden">
        {notifications.length === 0 ? (
          <div className="text-center py-20">
            <div className="h-14 w-14 rounded-2xl bg-muted flex items-center justify-center mx-auto mb-4">
              <Bell className="h-6 w-6 text-muted-foreground" />
            </div>
            <p className="text-sm font-semibold text-foreground">All caught up!</p>
            <p className="text-xs text-muted-foreground mt-1">No notifications yet</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {notifications.map((notif) => {
              const tc = typeConfig[notif.type] || { icon: Bell, color: 'bg-muted text-muted-foreground', label: 'Alert' };
              const Icon = tc.icon;
              return (
                <div
                  key={notif.id}
                  onClick={() => markAsRead(notif)}
                  className={`flex items-start gap-4 px-6 py-4 cursor-pointer transition-colors hover:bg-muted/20 ${!notif.isRead ? 'bg-primary/3' : ''}`}
                >
                  <div className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 mt-0.5 ${tc.color}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-0.5">
                      <p className={`text-sm leading-snug ${notif.isRead ? 'text-foreground' : 'font-semibold text-foreground'}`}>
                        {notif.title}
                      </p>
                      {!notif.isRead && <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />}
                      <span className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide ml-auto">{tc.label}</span>
                    </div>
                    <p className="text-xs text-muted-foreground line-clamp-2">{notif.message}</p>
                    <p className="text-[11px] text-muted-foreground/70 mt-1.5 font-medium">
                      {notif.timestamp?.toDate ? format(notif.timestamp.toDate(), 'MMM dd, yyyy · hh:mm a') : 'N/A'}
                    </p>
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="shrink-0 h-8 w-8 text-muted-foreground/40 hover:text-destructive hover:bg-destructive/10 rounded-xl"
                    onClick={(e) => { e.stopPropagation(); deleteNotif(notif); }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
