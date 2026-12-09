import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  PackagePlus,
  MapPin,
  Sparkles,
  Bell,
  FileText,
  Activity,
  Compass,
  ArrowRight,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { fetchNotifications, fetchPlatformStats, fetchRecoveries, fetchReports } from '../services/apiClient.js';
import FinderClaimsReview from '../components/FinderClaimsReview.jsx';
import { REPORT_STATUS_LABELS } from '../utils/constants.js';

export default function DashboardPage() {
  const { userProfile, getIdToken } = useAuth();
  const [stats, setStats] = useState(null);
  const [myReports, setMyReports] = useState([]);
  const [recentReports, setRecentReports] = useState([]);
  const [nearbyReports, setNearbyReports] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [recoveries, setRecoveries] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadDashboard() {
      try {
        const token = await getIdToken();
        const [statsRes, mineRes, recentRes, nearbyRes, notifRes, recRes] = await Promise.allSettled([
          fetchPlatformStats(),
          fetchReports({ mine: 'true', limit: 6 }, token),
          fetchReports({ limit: 4 }, token),
          userProfile?.city
            ? fetchReports({ city: userProfile.city, limit: 4 }, token)
            : Promise.resolve({ items: [] }),
          fetchNotifications({ limit: 4 }, token),
          fetchRecoveries(token),
        ]);

        if (!active) return;
        if (statsRes.status === 'fulfilled' && statsRes.value?.configured) {
          setStats(statsRes.value.stats);
        }
        if (mineRes.status === 'fulfilled') {
          setMyReports(mineRes.value.items || []);
        }
        if (recentRes.status === 'fulfilled') {
          setRecentReports(recentRes.value.items || []);
        }
        if (nearbyRes.status === 'fulfilled') {
          setNearbyReports(nearbyRes.value.items || []);
        }
        if (notifRes.status === 'fulfilled') {
          setNotifications(notifRes.value.notifications || []);
        }
        if (recRes.status === 'fulfilled') {
          setRecoveries(recRes.value.recoveries || []);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    loadDashboard();
    return () => {
      active = false;
    };
  }, [getIdToken, userProfile?.city]);

  const activeMyCount = myReports.filter((r) => r.status !== 'cancelled' && r.status !== 'closed').length;

  const statCards = [
    { label: 'Total Lost Items', value: stats?.totalLostItems ?? 0, icon: Search },
    { label: 'Total Found Items', value: stats?.totalFoundItems ?? 0, icon: PackagePlus },
    { label: 'Potential AI Matches', value: stats?.totalMatches ?? 0, icon: Sparkles },
    { label: 'My Active Reports', value: activeMyCount, icon: FileText },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      {/* Header & Quick Actions */}
      <div className="flex flex-col justify-between gap-6 rounded-2xl bg-navy-900 p-8 text-white lg:flex-row lg:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-violet-300">
            Findora AI Dashboard
          </p>
          <h1 className="mt-1 text-3xl font-bold">Welcome back, {userProfile?.fullName}</h1>
          <p className="mt-2 text-sm text-slate-300">
            {userProfile?.city}, {userProfile?.country} &middot; Account Role:{' '}
            <span className="font-semibold text-violet-300">{userProfile?.role}</span>
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Link
            to="/report-lost"
            className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            <Search className="h-4 w-4" />
            Report Lost Item
          </Link>
          <Link
            to="/report-found"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <PackagePlus className="h-4 w-4" />
            Report Found Item
          </Link>
          <Link
            to="/map"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <MapPin className="h-4 w-4" />
            Explore Map
          </Link>
          <Link
            to="/matches"
            className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
          >
            <Sparkles className="h-4 w-4" />
            View AI Matches
          </Link>
        </div>
      </div>

      {/* Stat Cards */}
      <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map((card) => (
          <div key={card.label} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-slate-600">{card.label}</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                <card.icon className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-3xl font-bold text-navy-900">{card.value}</p>
          </div>
        ))}
      </div>

      {/* Incoming Claims on Items Found by This User */}
      <div className="mt-8">
        <FinderClaimsReview />
      </div>

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        {/* My Active Reports */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
              <FileText className="h-4 w-4 text-violet-600" />
              My Reports
            </h2>
          </div>

          {loading ? (
            <p className="py-8 text-center text-xs text-slate-500">Loading your reports...</p>
          ) : myReports.length === 0 ? (
            <div className="py-10 text-center">
              <Compass className="mx-auto h-8 w-8 text-slate-300" />
              <p className="mt-3 text-sm font-semibold text-navy-900">You have no reports yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Lost or found an item? Submit your first report to begin AI matching.
              </p>
              <div className="mt-4 flex justify-center gap-3">
                <Link
                  to="/report-lost"
                  className="rounded-xl bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
                >
                  Report Lost Item
                </Link>
                <Link
                  to="/report-found"
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-navy-900 hover:bg-slate-50"
                >
                  Report Found Item
                </Link>
              </div>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {myReports.map((item) => (
                <Link
                  key={item.id}
                  to={`/reports/${item.id}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 transition-colors hover:border-violet-300 hover:bg-violet-50/30"
                >
                  <div className="min-w-0 pr-3">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          item.reportType === 'lost'
                            ? 'bg-rose-100 text-rose-700'
                            : 'bg-emerald-100 text-emerald-700'
                        }`}
                      >
                        {item.reportType}
                      </span>
                      <span className="truncate text-sm font-semibold text-navy-900">{item.itemName}</span>
                    </div>
                    <p className="mt-1 truncate text-xs text-slate-500">
                      {item.category} &middot; {item.approximateLocation}, {item.city}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                      {REPORT_STATUS_LABELS[item.status] || item.status}
                    </span>
                    <ArrowRight className="h-4 w-4 text-slate-400" />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Notifications + Nearby & Recent */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Bell className="h-4 w-4 text-violet-600" />
                My Notifications
              </h2>
              <Link to="/notifications" className="text-xs font-semibold text-violet-600 hover:text-violet-700">
                View All
              </Link>
            </div>
            {notifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No notifications yet. You will be alerted here when matches or claims occur.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {notifications.map((n) => (
                  <Link
                    key={n.id}
                    to="/notifications"
                    className={`block rounded-xl px-3.5 py-2.5 text-xs ${
                      n.read ? 'bg-slate-50 text-slate-700' : 'bg-violet-50 text-navy-900'
                    }`}
                  >
                    <p className="font-semibold">{n.title}</p>
                    <p className="mt-0.5 line-clamp-1 text-slate-500">{n.message}</p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Activity className="h-4 w-4 text-violet-600" />
                Nearby Reports &amp; Recovery Activity
              </h2>
              <Link to="/recovery" className="text-xs font-semibold text-violet-600 hover:text-violet-700">
                Recoveries ({recoveries.length})
              </Link>
            </div>
            {nearbyReports.length === 0 && recentReports.length === 0 && recoveries.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No community reports in {userProfile?.city} yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {recoveries.slice(0, 2).map((rec) => (
                  <Link
                    key={rec.id}
                    to="/recovery"
                    className="flex items-center justify-between rounded-xl bg-emerald-50 px-3.5 py-2.5 text-xs hover:bg-emerald-100"
                  >
                    <span className="truncate font-semibold text-emerald-900">
                      [RECOVERY: {rec.status}] {rec.foundItem?.itemName || 'Verified Item'}
                    </span>
                    <span className="shrink-0 text-emerald-700">Track</span>
                  </Link>
                ))}
                {(nearbyReports.length > 0 ? nearbyReports : recentReports).map((item) => (
                  <Link
                    key={item.id}
                    to={`/reports/${item.id}`}
                    className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5 text-xs hover:bg-slate-100"
                  >
                    <span className="truncate font-semibold text-navy-900">
                      [{item.reportType.toUpperCase()}] {item.itemName}
                    </span>
                    <span className="shrink-0 text-slate-500">{item.city}</span>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
