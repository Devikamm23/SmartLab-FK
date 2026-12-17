import React, { useState, useEffect, useRef } from 'react';
import { AppNotification, LabAbsenceRequest } from '../../types.ts';
import { api } from '../../services/api.ts';
import { realtimeNotifications } from '../../services/realtime.ts';
import { AbsenceRequestDetailModal } from './AbsenceRequestDetailModal.tsx';
import {
  Bell,
  CheckCheck,
  Check,
  Clock,
  Sparkles,
  X,
  AlertCircle
} from 'lucide-react';

interface NotificationBellProps {
  role: 'student' | 'faculty' | 'admin';
  onRequestUpdated?: (req: LabAbsenceRequest) => void;
  onNewNotification?: (notif: AppNotification, req?: LabAbsenceRequest) => void;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  role,
  onRequestUpdated,
  onNewNotification,
}) => {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isOpen, setIsOpen] = useState<boolean>(false);
  const [filterMode, setFilterMode] = useState<'all' | 'unread'>('all');
  const [selectedRequest, setSelectedRequest] = useState<LabAbsenceRequest | null>(null);
  const [liveToast, setLiveToast] = useState<AppNotification | null>(null);
  const [loadingDetailError, setLoadingDetailError] = useState<string | null>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const onNewNotificationRef = useRef(onNewNotification);
  const onRequestUpdatedRef = useRef(onRequestUpdated);

  useEffect(() => {
    onNewNotificationRef.current = onNewNotification;
    onRequestUpdatedRef.current = onRequestUpdated;
  }, [onNewNotification, onRequestUpdated]);

  const fetchNotifications = async () => {
    try {
      const res = await api.getNotifications();
      setNotifications(res.notifications || []);
      setUnreadCount(Number(res.unreadCount || 0));
    } catch {
      // Ignore silent background sync errors
    }
  };

  useEffect(() => {
    fetchNotifications();

    const unsubscribe = realtimeNotifications.subscribe((event) => {
      if (event.type === 'connected') {
        fetchNotifications();
      } else if (event.type === 'notification:new') {
        const incoming = event.notification;
        setNotifications((prev) => {
          const withoutDup = prev.filter((n) => n.id !== incoming.id);
          return [
            {
              ...incoming,
              is_read: Boolean(incoming.is_read),
              request: event.request || incoming.request || null,
            },
            ...withoutDup,
          ];
        });
        setUnreadCount(event.unreadCount);

        setLiveToast(incoming);
        if (toastTimerRef.current !== null) {
          window.clearTimeout(toastTimerRef.current);
        }
        toastTimerRef.current = window.setTimeout(() => {
          setLiveToast(null);
        }, 7000);

        onNewNotificationRef.current?.(incoming, event.request);
      } else if (event.type === 'request:updated') {
        setNotifications((prev) =>
          prev.map((n) =>
            n.request_id === event.request.id ? { ...n, request: event.request } : n
          )
        );
        setSelectedRequest((curr) =>
          curr && curr.id === event.request.id ? event.request : curr
        );
        onRequestUpdatedRef.current?.(event.request);
      } else if (event.type === 'notifications:read') {
        setUnreadCount(event.unreadCount);
        if (event.unreadCount === 0) {
          setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
        }
      }
    });

    return () => {
      unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const handleMarkAsRead = async (notifId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      const res = await api.markNotificationRead(notifId);
      setNotifications((prev) =>
        prev.map((n) => (n.id === notifId ? { ...n, is_read: true } : n))
      );
      setUnreadCount(res.unreadCount);
    } catch {
      // Ignore error
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await api.markAllNotificationsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // Ignore error
    }
  };

  const handleOpenNotification = async (notif: AppNotification) => {
    setLoadingDetailError(null);
    if (!notif.is_read) {
      handleMarkAsRead(notif.id);
    }

    if (notif.request_id) {
      try {
        const res = await api.getLabAbsenceRequestById(notif.request_id);
        setSelectedRequest(res.request);
        setIsOpen(false);
      } catch (err: any) {
        setLoadingDetailError(err.message || 'Unable to load request details.');
      }
    }
  };

  const visibleNotifications =
    filterMode === 'unread' ? notifications.filter((n) => !n.is_read) : notifications;

  const formatTimestamp = (iso: string) => {
    try {
      return new Date(iso).toLocaleString([], {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        aria-label="Notifications"
        className={`relative flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
          unreadCount > 0
            ? 'bg-sky-200 hover:bg-sky-100 border-sky-300 text-black'
            : 'bg-white/95 hover:bg-sky-100 border-sky-200 text-black'
        }`}
      >
        <Bell className={`w-4 h-4 ${unreadCount > 0 ? 'text-blue-950 animate-pulse' : 'text-blue-900'}`} />
        <span className="hidden sm:inline">Notifications</span>
        {unreadCount > 0 && (
          <span className="min-w-5 h-5 px-1.5 rounded-full bg-rose-500 text-white text-[10px] font-extrabold flex items-center justify-center tabular-nums shadow-md shadow-rose-500/30">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {/* Real-time pop-up alert toast when closed */}
      {liveToast && !isOpen && (
        <div
          onClick={() => {
            const target = liveToast;
            setLiveToast(null);
            handleOpenNotification(target);
          }}
          className="fixed bottom-5 right-5 z-50 max-w-sm bg-white border border-pink-300 rounded-2xl p-4 shadow-2xl cursor-pointer hover:border-pink-400 transition"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-pink-700">
              <Sparkles className="w-4 h-4 text-pink-500 shrink-0" />
              <span>{liveToast.title}</span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setLiveToast(null);
              }}
              className="text-slate-500 hover:text-slate-900"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-xs text-slate-800 mt-1.5 leading-relaxed">{liveToast.message}</p>
          <span className="text-[11px] font-semibold text-blue-600 mt-2 inline-block">
            Click to view request details &rarr;
          </span>
        </div>
      )}

      {/* Dropdown Notification History Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-300 rounded-2xl shadow-2xl z-50 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                <Bell className="w-3.5 h-3.5 text-pink-500" />
                <span>Real-Time Notifications</span>
              </h4>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {unreadCount} unread • {notifications.length} total
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-pink-100 hover:bg-pink-200 border border-pink-200 text-[11px] font-semibold text-pink-800 transition cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark All as Read</span>
              </button>
            )}
          </div>

          {/* All / Unread Switcher */}
          <div className="px-4 py-2 bg-[#0b1f3a] border-b border-blue-900 flex items-center gap-2 text-[11px]">
            <button
              type="button"
              onClick={() => setFilterMode('all')}
              className={`px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                filterMode === 'all' ? 'bg-sky-200 text-black border-sky-300' : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
              }`}
            >
              History ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('unread')}
              className={`px-2.5 py-1 rounded-lg border font-bold transition cursor-pointer ${
                filterMode === 'unread' ? 'bg-sky-200 text-black border-sky-300' : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {loadingDetailError && (
            <div className="px-4 py-2 bg-rose-50 border-b border-rose-200 text-[11px] text-rose-700 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{loadingDetailError}</span>
            </div>
          )}

          {/* List */}
          <div className="max-h-96 overflow-y-auto divide-y divide-slate-200">
            {visibleNotifications.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                {filterMode === 'unread'
                  ? 'All notifications are caught up.'
                  : 'No notifications yet.'}
              </div>
            ) : (
              visibleNotifications.map((notif) => (
                <div
                  key={notif.id}
                  onClick={() => handleOpenNotification(notif)}
                  className={`p-3.5 hover:bg-slate-100 transition cursor-pointer space-y-1.5 ${
                    !notif.is_read ? 'bg-pink-50 border-l-2 border-l-pink-400' : ''
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900 leading-snug">
                      {notif.title}
                    </span>
                    {!notif.is_read && (
                      <button
                        type="button"
                        onClick={(e) => handleMarkAsRead(notif.id, e)}
                        title="Mark as Read"
                        className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 border border-slate-300 text-[10px] font-semibold text-blue-700 cursor-pointer"
                      >
                        <Check className="w-3 h-3" />
                        <span>Mark Read</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-700 leading-relaxed">{notif.message}</p>
                  <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                    <span className="flex items-center gap-1 font-mono">
                      <Clock className="w-3 h-3" />
                      {formatTimestamp(notif.created_at)}
                    </span>
                    {notif.request_id && (
                      <span className="text-blue-600 font-semibold">Open Request &rarr;</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Request Detail & Decision Modal */}
      <AbsenceRequestDetailModal
        request={selectedRequest}
        canDecide={role === 'faculty' || role === 'admin'}
        onClose={() => setSelectedRequest(null)}
        onUpdated={(updated) => {
          setSelectedRequest(updated);
          setNotifications((prev) =>
            prev.map((n) => (n.request_id === updated.id ? { ...n, request: updated } : n))
          );
          if (onRequestUpdated) {
            onRequestUpdated(updated);
          }
        }}
      />
    </div>
  );
};
