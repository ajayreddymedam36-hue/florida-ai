import { Link } from 'react-router-dom';
import { ShieldCheck, Globe } from 'lucide-react';
import Logo from './Logo.jsx';

export default function Footer() {
  return (
    <footer className="border-t border-slate-800 bg-navy-950 text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="md:col-span-2">
            <Logo dark />
            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              Lost Something? Let AI Help You Find It. Findora AI connects people globally across cities,
              states, and countries through responsible multi-agent AI matching and private ownership verification.
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4 text-xs text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-violet-400" />
                Privacy-First Location Blurring
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Globe className="h-4 w-4 text-violet-400" />
                Global Coverage
              </span>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Platform</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/report-lost" className="hover:text-violet-300 transition-colors">
                  Report Lost Item
                </Link>
              </li>
              <li>
                <Link to="/report-found" className="hover:text-violet-300 transition-colors">
                  Report Found Item
                </Link>
              </li>
              <li>
                <Link to="/map" className="hover:text-violet-300 transition-colors">
                  Explore Map
                </Link>
              </li>
              <li>
                <Link to="/matches" className="hover:text-violet-300 transition-colors">
                  AI Matches
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">Support & Safety</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              <li>
                <Link to="/about" className="hover:text-violet-300 transition-colors">
                  About & Help
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-violet-300 transition-colors">
                  User Dashboard
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-violet-300 transition-colors">
                  Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-violet-300 transition-colors">
                  Create Account
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-800/80 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>© {new Date().getFullYear()} Findora AI. All rights reserved.</p>
          <p>AI suggestions require human verification before item recovery.</p>
        </div>
      </div>
    </footer>
  );
}
