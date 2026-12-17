import React from 'react';
import { User } from '../types.ts';
import { 
  Code2, 
  LogOut, 
  User as UserIcon, 
  ShieldCheck, 
  Sparkles,
  Laptop
} from 'lucide-react';

interface HeaderProps {
  user: User | null;
  onLogout: () => void;
  onOpenAuth: () => void;
  onOpenPasskeys?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ user, onLogout, onOpenAuth, onOpenPasskeys }) => {
  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200 text-black">
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        
        {/* Brand & Project Identity */}
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0b1f3a] via-blue-900 to-blue-700 p-0.5 flex items-center justify-center shadow-lg shadow-blue-900/20">
            <div className="w-full h-full bg-slate-50 rounded-[10px] flex items-center justify-center">
              <Code2 className="w-5 h-5 text-blue-900" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-extrabold tracking-wider text-lg text-black font-mono">
                SMART<span className="text-blue-900">LAB</span>
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide uppercase bg-sky-100 text-black border border-sky-300">
                <Sparkles className="w-2.5 h-2.5 text-blue-900" />
                Multi-Branch Coding Platform
              </span>
            </div>
            <p className="text-[11px] text-slate-700 hidden md:block">
              Unified Laboratory Execution & Faculty Monitoring System
            </p>
          </div>
        </div>

        {/* User Info & Actions */}
        <div className="flex items-center gap-3">
          {user ? (
            <div className="flex items-center gap-3">
              <div className="text-right hidden sm:block">
                <div className="flex items-center justify-end gap-1.5">
                  <span className="text-sm font-semibold text-black">{user.name}</span>
                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                    user.role === 'faculty' || user.role === 'admin'
                      ? 'bg-pink-100 text-pink-800 border border-pink-200'
                      : 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                  }`}>
                    {user.role}
                  </span>
                </div>
                <div className="text-xs text-slate-500 flex items-center justify-end gap-2">
                  {user.role === 'student' ? (
                    <>
                      <span className="font-mono text-blue-700 font-medium">{user.usn}</span>
                      <span>•</span>
                      <span>{user.branch} Sem {user.semester}</span>
                    </>
                  ) : (
                    <>
                      <span className="font-mono text-pink-700">{user.facultyId || 'FACULTY'}</span>
                      <span>•</span>
                      <span>{user.branch || 'Dept'}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Passkeys Management Button */}
              {onOpenPasskeys && (
                <button
                  onClick={onOpenPasskeys}
                  className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-50 border border-blue-200 text-blue-700 text-xs font-medium transition cursor-pointer"
                  title="Manage Biometric Passkeys"
                >
                  <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden md:inline">Passkeys</span>
                </button>
              )}

              <button
                onClick={onLogout}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-300 hover:border-rose-300 text-xs font-medium transition cursor-pointer"
                title="Sign Out"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button
                onClick={onOpenAuth}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium text-xs tracking-wide shadow-md shadow-blue-600/30 transition cursor-pointer"
              >
                <UserIcon className="w-4 h-4" />
                <span>Portal Sign In / Register</span>
              </button>
            </div>
          )}
        </div>

      </div>
    </header>
  );
};
