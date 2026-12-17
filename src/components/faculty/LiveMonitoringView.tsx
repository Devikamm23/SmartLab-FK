import React, { useState, useEffect } from 'react';
import { LiveStudentStatus, ActivitySession, PasteEvent } from '../../types.ts';
import { api } from '../../services/api.ts';
import { 
  Activity, 
  Radio, 
  History, 
  Clock, 
  Cpu, 
  Copy, 
  CheckCircle2, 
  AlertCircle, 
  PauseCircle, 
  WifiOff, 
  LogOut,
  RefreshCw
} from 'lucide-react';

export const LiveMonitoringView: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'live' | 'history'>('live');
  const [liveStudents, setLiveStudents] = useState<LiveStudentStatus[]>([]);
  const [sessions, setSessions] = useState<ActivitySession[]>([]);
  const [pasteEvents, setPasteEvents] = useState<PasteEvent[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [lastRefreshed, setLastRefreshed] = useState<string>(new Date().toLocaleTimeString());

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [liveRes, histRes] = await Promise.all([
        api.getLiveMonitoring(),
        api.getActivityHistory()
      ]);
      setLiveStudents(liveRes.students || []);
      setSessions(histRes.sessions || []);
      setPasteEvents(histRes.pasteEvents || []);
      setLastRefreshed(new Date().toLocaleTimeString());
    } catch (err) {
      console.error('Failed to load monitoring data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // Auto refresh live status every 15 seconds
    const interval = setInterval(() => {
      loadData();
    }, 15000);
    return () => clearInterval(interval);
  }, []);

  const formatDuration = (seconds?: number) => {
    if (!seconds) return '0m';
    const m = Math.floor(seconds / 60);
    const h = Math.floor(m / 60);
    if (h > 0) return `${h}h ${m % 60}m`;
    return `${m}m ${seconds % 60}s`;
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Active':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-700 border border-emerald-200">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping" />
            Active
          </span>
        );
      case 'Idle':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-700 border border-amber-200">
            <PauseCircle className="w-3.5 h-3.5 text-amber-600" />
            Idle (&gt;2 mins)
          </span>
        );
      case 'Disconnected':
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
            <WifiOff className="w-3.5 h-3.5 text-rose-600" />
            Disconnected
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-500 border border-slate-300">
            <LogOut className="w-3.5 h-3.5 text-slate-500" />
            Logged Out
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      
      {/* Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-black flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-900" />
            Student Laboratory Activity &amp; Proctoring
          </h2>
          <p className="text-xs text-slate-700">
            Real-time session monitoring with heartbeat tracking, active/idle time duration, and historical audit logs.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-[11px] text-slate-700 font-mono">
            Auto-refreshed: {lastRefreshed}
          </span>
          <button
            onClick={loadData}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 border border-sky-300 text-black text-xs font-semibold cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* View Tabs */}
      <div className="bg-[#0b1f3a] p-1.5 rounded-xl border border-blue-900 inline-flex flex-wrap items-center gap-1.5">
        <button
          onClick={() => setActiveTab('live')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
            activeTab === 'live'
              ? 'bg-sky-200 text-black border-sky-300 shadow-2xs'
              : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
          }`}
        >
          <Radio className={`w-3.5 h-3.5 ${activeTab === 'live' ? 'text-emerald-700' : 'text-emerald-300'}`} />
          <span>Live Monitoring ({liveStudents.filter(s => s.liveStatus === 'Active' || s.liveStatus === 'Idle').length} Online)</span>
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-xs font-bold transition cursor-pointer ${
            activeTab === 'history'
              ? 'bg-sky-200 text-black border-sky-300 shadow-2xs'
              : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Activity History &amp; Audit Logs</span>
        </button>
      </div>

      {/* TAB 1: LIVE MONITORING */}
      {activeTab === 'live' && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
          <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
            <span className="font-bold text-slate-900 uppercase tracking-wider">
              Enrolled Students Real-Time Status
            </span>
            <span className="text-slate-500 font-mono">
              Inactivity Threshold: 2 Minutes
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">USN</th>
                  <th className="py-3 px-4">Branch & Sem</th>
                  <th className="py-3 px-4">Current Status</th>
                  <th className="py-3 px-4">Active Duration</th>
                  <th className="py-3 px-4">Idle Duration</th>
                  <th className="py-3 px-4">Total Compilations</th>
                  <th className="py-3 px-4">Paste Events</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {liveStudents.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-slate-500">
                      No registered students yet. Live activity will appear here once students register and sign in.
                    </td>
                  </tr>
                ) : (
                  liveStudents.map((st) => (
                    <tr key={st.usn} className="hover:bg-slate-100 transition">
                      <td className="py-3.5 px-4 font-semibold text-slate-900">
                        {st.name}
                      </td>
                      <td className="py-3.5 px-4 font-mono font-bold text-blue-600">
                        {st.usn}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700">
                        {st.branch} Sem {st.semester}
                      </td>
                      <td className="py-3.5 px-4">
                        {getStatusBadge(st.liveStatus)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-emerald-600 font-semibold">
                        {formatDuration(st.active_seconds)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-amber-600 font-semibold">
                        {formatDuration(st.idle_seconds)}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-blue-700 font-bold">
                        {st.total_compilations || 0} Runs
                      </td>
                      <td className="py-3.5 px-4 font-mono text-slate-500">
                        {st.paste_count || 0}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: ACTIVITY HISTORY */}
      {activeTab === 'history' && (
        <div className="space-y-6">
          
          {/* Recent Sessions Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" />
                Recent Student Login Sessions
              </span>
              <span className="text-slate-500 font-mono">
                {sessions.length} Records
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Login Time</th>
                    <th className="py-3 px-4">Logout Time</th>
                    <th className="py-3 px-4">Active Time</th>
                    <th className="py-3 px-4">Idle Time</th>
                    <th className="py-3 px-4">Final Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {sessions.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-slate-500">
                        No student login sessions recorded yet.
                      </td>
                    </tr>
                  ) : (
                    sessions.map((sess) => (
                      <tr key={sess.id} className="hover:bg-slate-100 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900">{sess.student_name}</td>
                        <td className="py-3 px-4 font-mono text-blue-600">{sess.student_usn}</td>
                        <td className="py-3 px-4 text-slate-500">{new Date(sess.login_time).toLocaleString()}</td>
                        <td className="py-3 px-4 text-slate-500">
                          {sess.logout_time ? new Date(sess.logout_time).toLocaleString() : <span className="text-emerald-600 font-semibold">Active Session</span>}
                        </td>
                        <td className="py-3 px-4 font-mono text-emerald-600">{formatDuration(sess.active_seconds)}</td>
                        <td className="py-3 px-4 font-mono text-amber-600">{formatDuration(sess.idle_seconds)}</td>
                        <td className="py-3 px-4">
                          <span className="px-2 py-0.5 rounded text-[10px] font-mono bg-slate-100 border border-slate-300 text-slate-700">
                            {sess.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paste Audit Log */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Copy className="w-4 h-4 text-amber-600" />
                Monaco Editor Paste Activity Logs
              </span>
              <span className="text-slate-500 font-mono">
                {pasteEvents.length} Recorded Events
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Student</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Assignment</th>
                    <th className="py-3 px-4">Characters</th>
                    <th className="py-3 px-4">Timestamp</th>
                    <th className="py-3 px-4">Pasted Content Snippet</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {pasteEvents.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500">
                        No paste events recorded yet.
                      </td>
                    </tr>
                  ) : (
                    pasteEvents.map((pe) => (
                      <tr key={pe.id} className="hover:bg-slate-100 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900">{pe.student_name}</td>
                        <td className="py-3 px-4 font-mono text-blue-600">{pe.student_usn}</td>
                        <td className="py-3 px-4 text-slate-500">{pe.assignment_title || 'Workspace'}</td>
                        <td className="py-3 px-4 font-mono font-bold text-amber-600">
                          {pe.character_count} chars
                        </td>
                        <td className="py-3 px-4 text-slate-500 font-mono text-[11px]">
                          {new Date(pe.timestamp).toLocaleTimeString()}
                        </td>
                        <td className="py-3 px-4 font-mono text-slate-500 max-w-sm truncate text-[11px]">
                          {pe.pasted_snippet}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

    </div>
  );
};
