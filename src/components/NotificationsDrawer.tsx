import React, { useEffect, useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { fetchNotifications, markNotificationRead } from '../lib/flickApi';
import type { NotificationItem } from '../types/flick';
import { MediaAvatar } from './MediaAvatar';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({ open, onClose }) => {
  const { user } = useAuth();
  const { liveNotifications, clearLiveNotification } = useSocket();
  const navigate = useNavigate();
  const [persisted, setPersisted] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    setLoading(true);
    fetchNotifications(user.uid)
      .then(setPersisted)
      .finally(() => setLoading(false));
  }, [open, user]);

  if (!open) return null;

  const combined = [...liveNotifications];
  for (const n of persisted) {
    if (!combined.some((c) => c.id === n.id)) combined.push(n);
  }

  const handleRead = async (notif: NotificationItem) => {
    clearLiveNotification(notif.id);
    if (!notif.read) {
      await markNotificationRead(notif.id).catch(() => {});
      setPersisted((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    }
    if (notif.targetPath) {
      navigate(notif.targetPath);
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm">
      <div className="h-full w-full max-w-md border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101827] flex flex-col">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-orange-500" />
            <h2 className="text-base font-semibold text-slate-900 dark:text-white">
              Notifications
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close notifications"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
          {!user ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Sign in to receive real-time follower, connection, message, and opportunity alerts.
            </div>
          ) : loading && combined.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              Loading activity...
            </div>
          ) : combined.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              You are all caught up. Activity from your network appears here in real time.
            </div>
          ) : (
            combined.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => handleRead(item)}
                className={`w-full text-left flex items-start gap-3 px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors ${
                  item.read ? 'opacity-70' : ''
                }`}
              >
                <MediaAvatar src={item.actorPhotoUrl} name={item.actorName} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">
                      {item.title}
                    </p>
                    {!item.read && (
                      <Check className="h-3.5 w-3.5 text-orange-500 shrink-0" />
                    )}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                    {item.body}
                  </p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
