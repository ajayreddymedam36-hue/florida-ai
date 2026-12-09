import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Check, Loader2, Sparkles, ShieldCheck, Info } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/apiClient.js';

function getNotificationLink(notification) {
  const meta = notification.metadata || {};
  if (meta.recoveryId) return '/recovery';
  if (notification.type === 'claim_submitted' && meta.foundItemId) {
    return `/reports/${meta.foundItemId}`;
  }
  if (meta.claimId) return `/claims/${meta.claimId}/verify`;
  if (meta.matchId) return '/matches';
  if (meta.reportId) return `/reports/${meta.reportId}`;
  return null;
}

function NotificationIcon({ type }) {
  if (type === 'potential_match_found') return <Sparkles className="h-4 w-4 text-violet-600" />;
  if (type?.startsWith('verification') || type === 'claim_submitted') {
    return <ShieldCheck className="h-4 w-4 text-emerald-600" />;
  }
  return <Info className="h-4 w-4 text-navy-700" />;
}

export default function NotificationsPage() {
  const { getIdToken } = useAuth();
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [error, setError] = useState('');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getIdToken();
      const res = await fetchNotifications({ unreadOnly, limit: 50 }, token);
      setConfigured(res.configured !== false);
      setNotifications(res.notifications || []);
      setUnreadCount(res.unreadCount || 0);
    } catch (err) {
      setError(err.message || 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [getIdToken, unreadOnly]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  async function handleMarkRead(id) {
    try {
      const token = await getIdToken();
      await markNotificationRead(id, token);
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Unable to mark notification as read.');
    }
  }

  async function handleMarkAllRead() {
    try {
      const token = await getIdToken();
      await markAllNotificationsRead(token);
      await loadNotifications();
    } catch (err) {
      setError(err.message || 'Unable to mark all as read.');
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="flex items-center gap-2.5 text-3xl font-bold text-navy-900">
            <Bell className="h-7 w-7 text-violet-600" />
            Notifications
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            In-app alerts for AI matches, claims, verification outcomes, and recovery updates.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setUnreadOnly((prev) => !prev)}
            className={`rounded-xl border px-3.5 py-2 text-xs font-semibold ${
              unreadOnly
                ? 'border-violet-600 bg-violet-50 text-violet-700'
                : 'border-slate-200 bg-white text-navy-900 hover:bg-slate-50'
            }`}
          >
            {unreadOnly ? 'Showing Unread Only' : `All (${unreadCount} Unread)`}
          </button>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-navy-800"
            >
              <CheckCheck className="h-3.5 w-3.5" />
              Mark All Read
            </button>
          )}
        </div>
      </div>

      {!configured && (
        <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
          Supabase is not configured yet. Configure Supabase credentials to store and view notifications.
        </div>
      )}

      {error && (
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex py-16 items-center justify-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-violet-600" />
          Loading notifications...
        </div>
      ) : notifications.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-sm">
          <Bell className="mx-auto h-9 w-9 text-slate-300" />
          <p className="mt-3 text-base font-bold text-navy-900">You’re all caught up</p>
          <p className="mt-1 text-xs text-slate-500">
            Notifications appear here whenever AI matches, verification requests, or status updates occur.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-3">
          {notifications.map((n) => {
            const targetLink = getNotificationLink(n);
            return (
              <div
                key={n.id}
                className={`flex flex-col justify-between gap-4 rounded-2xl border p-5 shadow-sm sm:flex-row sm:items-center ${
                  n.read ? 'border-slate-200 bg-white' : 'border-violet-200 bg-violet-50/40'
                }`}
              >
                <div className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white shadow-xs">
                    <NotificationIcon type={n.type} />
                  </span>
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-sm font-bold text-navy-900">{n.title}</h2>
                      {!n.read && (
                        <span className="rounded-full bg-violet-600 px-2 py-0.5 text-[10px] font-bold text-white">
                          NEW
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
                    <p className="mt-1.5 text-[11px] text-slate-400">
                      {new Date(n.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {targetLink && (
                    <Link
                      to={targetLink}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                    >
                      Open
                    </Link>
                  )}
                  {!n.read && (
                    <button
                      type="button"
                      onClick={() => handleMarkRead(n.id)}
                      className="inline-flex items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-violet-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Mark Read
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
