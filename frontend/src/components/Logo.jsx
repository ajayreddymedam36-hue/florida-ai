import { Sparkles, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';

export default function Logo({ dark = false }) {
  return (
    <Link to="/" className="inline-flex items-center gap-2.5 group focus:outline-none">
      <span className="relative flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-violet-600 to-indigo-700 text-white shadow-md shadow-violet-600/25 transition-transform group-hover:scale-105">
        <Compass className="h-5 w-5" />
        <Sparkles className="absolute -right-1 -top-1 h-3.5 w-3.5 text-violet-300" />
      </span>
      <div className="flex flex-col leading-tight">
        <span className={`text-lg font-bold tracking-tight ${dark ? 'text-white' : 'text-navy-900'}`}>
          Findora <span className="text-violet-500">AI</span>
        </span>
        <span className={`text-[10px] font-medium tracking-wider uppercase ${dark ? 'text-slate-300' : 'text-slate-500'}`}>
          Global Recovery Network
        </span>
      </div>
    </Link>
  );
}
