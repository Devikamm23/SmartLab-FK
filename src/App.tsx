/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { User, ALL_BRANCHES } from './types.ts';
import { api, getStoredToken, clearStoredToken } from './services/api.ts';
import { Header } from './components/Header.tsx';
import { AuthModal } from './components/auth/AuthModal.tsx';
import { PasskeySettingsModal } from './components/auth/PasskeySettingsModal.tsx';
import { StudentDashboard } from './components/student/StudentDashboard.tsx';
import { FacultyDashboard } from './components/faculty/FacultyDashboard.tsx';
import { UnauthorizedAccess } from './components/common/UnauthorizedAccess.tsx';
import { 
  ShieldCheck, 
  GraduationCap, 
  LogIn, 
  ArrowRight,
  Layers
} from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [isAuthOpen, setIsAuthOpen] = useState<boolean>(false);
  const [isPasskeysOpen, setIsPasskeysOpen] = useState<boolean>(false);
  const [isLoadingAuth, setIsLoadingAuth] = useState<boolean>(true);
  const [urlHash, setUrlHash] = useState<string>(() => window.location.hash || window.location.search);

  // Sync URL hash / query state for direct link protection
  useEffect(() => {
    const handleUrlChange = () => {
      setUrlHash(window.location.hash || window.location.search);
    };

    window.addEventListener('hashchange', handleUrlChange);
    window.addEventListener('popstate', handleUrlChange);
    return () => {
      window.removeEventListener('hashchange', handleUrlChange);
      window.removeEventListener('popstate', handleUrlChange);
    };
  }, []);

  // Validate and restore persisted session against SQLite backend database on startup
  useEffect(() => {
    let cancelled = false;

    async function checkAuth() {
      const token = getStoredToken();
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          if (token) {
            const res = await api.getCurrentUser();
            if (!cancelled) {
              setCurrentUser(res.user || null);
            }
          } else {
            const res = await api.restoreSession();
            if (!cancelled) {
              setCurrentUser(res.authenticated && res.user ? res.user : null);
            }
          }
          break;
        } catch (err: any) {
          if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
            clearStoredToken();
            if (!cancelled) setCurrentUser(null);
            break;
          }
          // Transient startup/network error while backend boots: retry briefly without deleting stored token
          if (attempt < 2) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          if (!cancelled) setCurrentUser(null);
        }
      }

      if (!cancelled) {
        setIsLoadingAuth(false);
      }
    }

    checkAuth();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogout = async () => {
    await api.logout();
    setCurrentUser(null);
    window.location.hash = '';
    setUrlHash('');
  };

  if (isLoadingAuth) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center text-slate-800">
        <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-3" />
        <span>Initializing SmartLab Academic Gateway...</span>
      </div>
    );
  }

  // Determine if direct URL tampering or forbidden cross-role access is attempted
  const lowerUrl = urlHash.toLowerCase();
  const isStudentAttemptingFaculty = currentUser?.role === 'student' && (lowerUrl.includes('faculty') || lowerUrl.includes('admin'));
  const isFacultyAttemptingStudent = (currentUser?.role === 'faculty' || currentUser?.role === 'admin') && lowerUrl.includes('student');

  return (
    <div className="min-h-screen bg-white text-black flex flex-col selection:bg-sky-200 selection:text-black">
      
      {/* Universal Top Header */}
      <Header
        user={currentUser}
        onLogout={handleLogout}
        onOpenAuth={() => setIsAuthOpen(true)}
        onOpenPasskeys={() => setIsPasskeysOpen(true)}
      />

      {/* Main Body */}
      <main className="flex-1">
        {currentUser ? (
          /* Check Role-Based Access Control (RBAC) */
          isStudentAttemptingFaculty ? (
            <UnauthorizedAccess
              user={currentUser}
              attemptedRole="faculty"
              onReturn={() => {
                window.location.hash = '';
                window.history.pushState(null, '', window.location.pathname);
                setUrlHash('');
              }}
            />
          ) : isFacultyAttemptingStudent ? (
            <UnauthorizedAccess
              user={currentUser}
              attemptedRole="student"
              onReturn={() => {
                window.location.hash = '';
                window.history.pushState(null, '', window.location.pathname);
                setUrlHash('');
              }}
            />
          ) : currentUser.role === 'student' ? (
            /* Student is strictly restricted to StudentDashboard */
            <StudentDashboard user={currentUser} />
          ) : (
            /* Faculty is strictly restricted to FacultyDashboard */
            <FacultyDashboard user={currentUser} />
          )
        ) : (
          /* Landing Screen (When not signed in) */
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-12">
            
            {/* Hero Section */}
            <div className="text-center space-y-4 max-w-3xl mx-auto pt-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 text-blue-600 border border-blue-200 text-xs font-semibold tracking-wide uppercase">
                <ShieldCheck className="w-3.5 h-3.5" />
                Role-Based Access Control Enforced
              </div>

              <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight">
                SMART<span className="text-blue-500">LAB</span>
              </h1>
              <p className="text-sm sm:text-base font-semibold text-slate-700">
                Unified Multi-Branch Coding Platform &amp; Faculty Monitoring System
              </p>
              <p className="text-xs sm:text-sm text-slate-500 max-w-2xl mx-auto leading-relaxed">
                Empowering engineering students and faculty with secure credential authentication, isolated role-based access, sandboxed multi-language code execution, and proctoring.
              </p>

              {/* Login Portal Trigger Buttons */}
              <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
                <button
                  onClick={() => setIsAuthOpen(true)}
                  className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs tracking-wider transition cursor-pointer shadow-xl shadow-blue-600/30 flex items-center gap-2"
                >
                  <LogIn className="w-4 h-4" />
                  <span>Student Sign In / Register</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  onClick={() => setIsAuthOpen(true)}
                  className="px-6 py-3 rounded-xl bg-pink-100 hover:bg-pink-200 text-pink-900 border border-pink-300 font-bold text-xs tracking-wider transition cursor-pointer flex items-center gap-2 shadow-sm shadow-pink-200/50"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Faculty Console Access</span>
                </button>
              </div>
            </div>

            {/* 2 Main Role Portals */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-4xl mx-auto">
              
              {/* Option 1: Student Portal */}
              <div 
                onClick={() => setIsAuthOpen(true)}
                className="bg-white border border-slate-200 hover:border-blue-300 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-4 cursor-pointer group transition duration-200 hover:-translate-y-1"
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-blue-100 border border-blue-200 text-blue-600 flex items-center justify-center group-hover:scale-105 transition">
                    <LogIn className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-blue-700">
                    Student Laboratory Portal
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Access your assigned laboratory works, Monaco coding editor, quizzes, and automatic performance progress using your USN and password.
                  </p>
                </div>
                <div className="flex items-center text-xs font-bold text-blue-600 gap-1 pt-2">
                  <span>Sign In / Register</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </div>
              </div>

              {/* Option 2: Faculty Portal */}
              <div 
                onClick={() => setIsAuthOpen(true)}
                className="bg-white border border-slate-200 hover:border-pink-300 rounded-2xl p-6 shadow-xl flex flex-col justify-between space-y-4 cursor-pointer group transition duration-200 hover:-translate-y-1"
              >
                <div className="space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-pink-100 border border-pink-200 text-pink-600 flex items-center justify-center group-hover:scale-105 transition">
                    <GraduationCap className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-slate-900 group-hover:text-pink-700">
                    Faculty Control Console
                  </h3>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Protected console for approved faculty to assign labs, evaluate submissions, grade code, inspect live heartbeats, and download student scores by branch, semester, and batch.
                  </p>
                </div>
                <div className="flex items-center text-xs font-bold text-pink-600 gap-1 pt-2">
                  <span>Faculty Sign In</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition" />
                </div>
              </div>

            </div>

            {/* Supported Branches Showcase */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-2">
                <Layers className="w-4 h-4 text-blue-600" />
                Supported Engineering Disciplines (Semesters 1 through 8)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-2.5 text-center text-xs">
                {ALL_BRANCHES.map(b => (
                  <div key={b.id} className="bg-slate-50 border border-slate-200 p-3 rounded-xl">
                    <span className="font-mono font-bold text-blue-600 block">{b.id}</span>
                    <span className="text-[10px] text-slate-500 line-clamp-1 mt-0.5">{b.name}</span>
                  </div>
                ))}
              </div>
            </div>

          </div>
        )}
      </main>

      {/* Auth Modal */}
      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        onAuthSuccess={(user) => setCurrentUser(user)}
      />

      {/* Passkey Management Modal */}
      {currentUser && (
        <PasskeySettingsModal
          isOpen={isPasskeysOpen}
          onClose={() => setIsPasskeysOpen(false)}
          user={currentUser}
        />
      )}

    </div>
  );
}
