import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  PackagePlus,
  Eye,
  GitCompare,
  ShieldCheck,
  Bell,
  Handshake,
  MapPin,
  Lock,
  Globe2,
  ArrowRight,
  Sparkles,
  Server,
  AlertCircle,
} from 'lucide-react';
import { fetchPlatformStats, fetchSystemHealth } from '../services/apiClient.js';
import { appConfig } from '../utils/config.js';
import StatusBadge from '../components/StatusBadge.jsx';

const workflowSteps = [
  {
    step: '01',
    title: 'Report Lost or Found Item',
    description:
      'Upload an item photo, description, and approximate location without ever exposing your home address.',
  },
  {
    step: '02',
    title: 'AI Vision & Matching',
    description:
      'Our Vision and Matching Agents analyze visual traits, category, location proximity, and timestamps.',
  },
  {
    step: '03',
    title: 'Private Ownership Verification',
    description:
      'Claimants answer private verification questions generated from non-public details before any match is approved.',
  },
  {
    step: '04',
    title: 'Safe Coordinated Recovery',
    description:
      'Our Recovery Coordinator suggests safe public handover spots or authorized lost-and-found desks.',
  },
];

const aiAgents = [
  {
    name: '1. Vision Agent',
    file: 'visionAgent.js',
    icon: Eye,
    description:
      'Extracts visible item category, colors, brand, text, and distinctive physical traits from uploaded photos without inventing unseen details.',
  },
  {
    name: '2. Matching Agent',
    file: 'matchingAgent.js',
    icon: GitCompare,
    description:
      'Combines Gemini analysis with configurable weighted scoring across visual traits, description, characteristics, location, and time.',
  },
  {
    name: '3. Verification Agent',
    file: 'verificationAgent.js',
    icon: ShieldCheck,
    description:
      'Generates private ownership questions, evaluates answers against hidden reporter details, and escalates uncertain claims to admins.',
  },
  {
    name: '4. Notification Agent',
    file: 'notificationAgent.js',
    icon: Bell,
    description:
      'Sends real-time in-app alerts for potential matches, verification requests, claim decisions, and recovery milestones.',
  },
  {
    name: '5. Recovery Coordinator',
    file: 'recoveryAgent.js',
    icon: Handshake,
    description:
      'Manages recovery states, custody records, and safe public handover coordination while protecting personal privacy.',
  },
];

export default function LandingPage() {
  const [health, setHealth] = useState(null);
  const [stats, setStats] = useState(null);
  const [healthError, setHealthError] = useState('');
  const [loadingHealth, setLoadingHealth] = useState(true);

  useEffect(() => {
    let active = true;
    Promise.allSettled([fetchSystemHealth(), fetchPlatformStats()])
      .then(([healthRes, statsRes]) => {
        if (!active) return;
        if (healthRes.status === 'fulfilled') {
          setHealth(healthRes.value);
          setHealthError('');
        } else {
          setHealthError(healthRes.reason?.message || 'Unable to reach backend API');
        }
        if (statsRes.status === 'fulfilled' && statsRes.value?.configured) {
          setStats(statsRes.value.stats);
        }
      })
      .finally(() => {
        if (active) setLoadingHealth(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-b from-navy-950 via-navy-900 to-navy-800 text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(124,58,237,0.28),transparent_45%)]" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8 lg:py-28">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-400/30 bg-violet-500/15 px-3.5 py-1.5 text-xs font-semibold text-violet-200">
                <Sparkles className="h-3.5 w-3.5 text-violet-300" />
                5-Agent Orchestrated AI Lost &amp; Found Platform
              </div>
              <h1 className="mt-6 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Lost Something?{' '}
                <span className="bg-gradient-to-r from-violet-300 to-indigo-300 bg-clip-text text-transparent">
                  Let AI Help You Find It.
                </span>
              </h1>
              <p className="mt-6 max-w-2xl text-lg leading-relaxed text-slate-300">
                Findora AI connects people across cities, states, and countries using multimodal image
                analysis, transparent match scoring, private ownership verification, and safe recovery
                coordination.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link
                  to="/report-lost"
                  className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3.5 text-sm font-semibold text-white shadow-lg shadow-violet-600/30 transition-all hover:bg-violet-500"
                >
                  <Search className="h-4 w-4" />
                  Report Lost Item
                </Link>
                <Link
                  to="/report-found"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-500/50 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20"
                >
                  <PackagePlus className="h-4 w-4" />
                  Report Found Item
                </Link>
              </div>
            </div>

            {/* Live System & Integration Status Card (No Fake Stats) */}
            <div className="lg:col-span-5">
              <div className="rounded-2xl border border-white/10 bg-white/5 p-6 backdrop-blur-md">
                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                  <div className="flex items-center gap-2.5">
                    <Server className="h-5 w-5 text-violet-300" />
                    <h2 className="text-sm font-semibold text-white">Live Platform Status</h2>
                  </div>
                  {loadingHealth ? (
                    <span className="text-xs text-slate-300">Checking API...</span>
                  ) : health ? (
                    <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-300">
                      Backend Online
                    </span>
                  ) : (
                    <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-xs font-semibold text-rose-300">
                      Backend Offline
                    </span>
                  )}
                </div>

                {healthError ? (
                  <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="font-semibold">Backend API not reachable</p>
                      <p className="mt-1 text-rose-200/80">
                        Start the backend server on <code className="text-white">{appConfig.apiBaseUrl}</code>{' '}
                        to inspect live agent and service status. ({healthError})
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3 text-sm">
                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5">
                      <span className="text-slate-300">Supabase (Auth, DB &amp; Storage)</span>
                      <StatusBadge ok={Boolean(health?.integrations?.supabase?.configured && appConfig.supabaseConfigured)} />
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5">
                      <span className="text-slate-300">Google Gemini API</span>
                      <StatusBadge ok={Boolean(health?.integrations?.gemini?.configured)} />
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5">
                      <span className="text-slate-300">Maps ({appConfig.mapsProvider})</span>
                      <StatusBadge ok={appConfig.mapsConfigured} />
                    </div>
                    <div className="flex items-center justify-between rounded-xl bg-white/5 px-3.5 py-2.5">
                      <span className="text-slate-300">Orchestrated AI Agents</span>
                      <span className="text-xs font-semibold text-violet-300">
                        {health?.agents?.length || 5} Registered
                      </span>
                    </div>
                  </div>
                )}

                {stats ? (
                  <div className="mt-4 grid grid-cols-2 gap-2.5 border-t border-white/10 pt-4 text-center">
                    <div className="rounded-xl bg-white/5 p-2.5">
                      <p className="text-lg font-bold text-white">{stats.totalLostItems}</p>
                      <p className="text-[11px] text-slate-300">Lost Reports</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-2.5">
                      <p className="text-lg font-bold text-white">{stats.totalFoundItems}</p>
                      <p className="text-[11px] text-slate-300">Found Reports</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-2.5">
                      <p className="text-lg font-bold text-violet-300">{stats.totalMatches}</p>
                      <p className="text-[11px] text-slate-300">AI Matches</p>
                    </div>
                    <div className="rounded-xl bg-white/5 p-2.5">
                      <p className="text-lg font-bold text-emerald-300">{stats.totalRecoveredItems}</p>
                      <p className="text-[11px] text-slate-300">Recovered</p>
                    </div>
                  </div>
                ) : (
                  <p className="mt-4 text-xs leading-relaxed text-slate-400">
                    Live PostgreSQL statistics will appear here automatically once Supabase credentials are configured.
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* How It Works */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-bold uppercase tracking-widest text-violet-600">How It Works</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy-900">
            From Lost Report to Verified Recovery
          </h2>
          <p className="mt-3 text-slate-600">
            Every step is orchestrated by our Node.js backend so AI speeds up discovery while human
            verification protects ownership.
          </p>
        </div>

        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {workflowSteps.map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md"
            >
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-violet-100 text-xs font-bold text-violet-700">
                {item.step}
              </span>
              <h3 className="mt-4 text-base font-bold text-navy-900">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Five AI Agents */}
      <section className="border-y border-slate-200 bg-white py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-2xl">
              <p className="text-xs font-bold uppercase tracking-widest text-violet-600">
                Central Orchestrator Architecture
              </p>
              <h2 className="mt-2 text-3xl font-bold tracking-tight text-navy-900">
                Five Specialized AI Agents
              </h2>
              <p className="mt-3 text-slate-600">
                Each agent runs as a dedicated module inside our backend and reports to{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs text-navy-800">
                  agentOrchestrator.js
                </code>
                .
              </p>
            </div>
            <Link
              to="/matches"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-violet-600 hover:text-violet-700"
            >
              Explore AI Matches <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {aiAgents.map((agent) => (
              <div
                key={agent.name}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-6 transition-colors hover:border-violet-300 hover:bg-white"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 text-violet-300">
                    <agent.icon className="h-5 w-5" />
                  </span>
                  <code className="rounded-md bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700">
                    {agent.file}
                  </code>
                </div>
                <h3 className="mt-4 text-lg font-bold text-navy-900">{agent.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{agent.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Map Feature Preview & Safety Section */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Map Preview Card */}
          <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-lg bg-violet-50 px-3 py-1.5 text-xs font-semibold text-violet-700">
                <MapPin className="h-4 w-4" />
                Global Map &amp; Location Search
              </div>
              <h3 className="mt-4 text-2xl font-bold text-navy-900">
                Explore Approximate Reports Worldwide
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Filter lost and found reports by country, city, category, date, and radius. Public markers
                always use blurred or approximate zones — never home addresses.
              </p>

              <div className="mt-6 rounded-xl border border-emerald-200 bg-emerald-50/70 p-5 text-sm text-emerald-900">
                <p className="font-semibold">Interactive Map Ready ({appConfig.mapsProvider})</p>
                <p className="mt-1 text-xs text-emerald-800">
                  Interactive global maps, pin placement, and free location lookup are active with zero billing
                  setup required.
                </p>
              </div>
            </div>

            <div className="mt-6">
              <Link
                to="/map"
                className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-navy-800"
              >
                Open Explore Map <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>

          {/* Safety & Privacy Card */}
          <div className="flex flex-col justify-between rounded-2xl bg-navy-900 p-8 text-white shadow-sm">
            <div>
              <div className="inline-flex items-center gap-2 rounded-lg bg-violet-500/20 px-3 py-1.5 text-xs font-semibold text-violet-200">
                <Lock className="h-4 w-4" />
                Security &amp; Privacy First
              </div>
              <h3 className="mt-4 text-2xl font-bold">Built to Prevent False Claims</h3>
              <ul className="mt-5 space-y-3.5 text-sm text-slate-300">
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <span>AI match scores are suggestions only — never automatic proof of ownership.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <span>Hidden distinctive details and verification answers stay strictly private.</span>
                </li>
                <li className="flex items-start gap-2.5">
                  <Globe2 className="mt-0.5 h-4 w-4 shrink-0 text-violet-400" />
                  <span>Safe public handover points and authorized lost-and-found desks only.</span>
                </li>
              </ul>
            </div>

            <div className="mt-6">
              <Link
                to="/about"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/20"
              >
                Read Safety Guidelines <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
