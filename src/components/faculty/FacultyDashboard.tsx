import React, { useState, useEffect } from 'react';
import { User, Assignment } from '../../types.ts';
import { api } from '../../services/api.ts';
import { 
  LayoutDashboard, 
  FileCode2, 
  CheckCheck, 
  Users, 
  HelpCircle, 
  Activity, 
  Download,
  Settings,
  Plus,
  BookOpen,
  Award,
  Clock,
  Radio,
  Sparkles,
  TrendingUp,
  Cpu,
  CalendarCheck2
} from 'lucide-react';
import { AssignLabView } from './AssignLabView.tsx';
import { SubmissionsView } from './SubmissionsView.tsx';
import { StudentEnrollmentView } from './StudentEnrollmentView.tsx';
import { QuizManagementView } from './QuizManagementView.tsx';
import { LiveMonitoringView } from './LiveMonitoringView.tsx';
import { PerformanceAnalysisView } from './PerformanceAnalysisView.tsx';
import { ScoreExportView } from './ScoreExportView.tsx';
import { Judge0SettingsModal } from './Judge0SettingsModal.tsx';
import { AttendanceManagementView } from './AttendanceManagementView.tsx';
import { NotificationBell } from '../common/NotificationBell.tsx';
import { UnauthorizedAccess } from '../common/UnauthorizedAccess.tsx';

interface FacultyDashboardProps {
  user: User;
}

type FacultyTab = 
  | 'overview'
  | 'performance'
  | 'records'
  | 'assign'
  | 'submissions'
  | 'enrollment'
  | 'quizzes'
  | 'monitoring'
  | 'absence'
  | 'scores';

export const FacultyDashboard: React.FC<FacultyDashboardProps> = ({ user }) => {
  // Strict Role Guard: Students attempting to render FacultyDashboard receive 403 Forbidden screen
  if (user.role !== 'faculty' && user.role !== 'admin') {
    return <UnauthorizedAccess user={user} attemptedRole="faculty" />;
  }

  const [activeTab, setActiveTab] = useState<FacultyTab>('overview');
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [liveStudents, setLiveStudents] = useState<any[]>([]);
  const [pendingAbsenceCount, setPendingAbsenceCount] = useState<number>(0);
  const [absenceRefreshSignal, setAbsenceRefreshSignal] = useState<number>(0);
  const [showJudge0Modal, setShowJudge0Modal] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [assignRes, liveRes, absenceRes] = await Promise.all([
        api.getAssignments(),
        api.getLiveMonitoring(),
        api.getFacultyLabAbsenceRequests().catch(() => ({ counts: { pending: 0 } }))
      ]);
      setAssignments(assignRes.assignments || []);
      setLiveStudents(liveRes.students || []);
      setPendingAbsenceCount(absenceRes.counts?.pending || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const totalSubmissions = assignments.reduce((acc, a) => acc + (a.submitted_count || 0), 0);
  const totalEvaluated = assignments.reduce((acc, a) => acc + (a.evaluated_count || 0), 0);
  const pendingEvaluations = Math.max(0, totalSubmissions - totalEvaluated);
  const onlineStudentsCount = liveStudents.filter(s => s.liveStatus === 'Active' || s.liveStatus === 'Idle').length;

  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);

  const navItems: Array<{
    id: FacultyTab;
    label: string;
    icon: React.ReactNode;
    activeClass?: string;
    badge?: number | string;
    badgeClass?: string;
  }> = [
    {
      id: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'performance',
      label: 'Performance Analysis',
      icon: <TrendingUp className={`w-4 h-4 shrink-0 ${activeTab === 'performance' ? 'text-black' : 'text-sky-300'}`} />,
    },
    {
      id: 'records',
      label: 'Lab Journal Marks',
      icon: <BookOpen className={`w-4 h-4 shrink-0 ${activeTab === 'records' ? 'text-black' : 'text-emerald-300'}`} />,
    },
    {
      id: 'assign',
      label: 'Assign Lab Program',
      icon: <FileCode2 className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'submissions',
      label: 'Code Evaluation',
      icon: <CheckCheck className="w-4 h-4 shrink-0" />,
      badge: pendingEvaluations > 0 ? pendingEvaluations : undefined,
      badgeClass: 'bg-amber-300 text-black font-bold',
    },
    {
      id: 'enrollment',
      label: 'Student Directory',
      icon: <Users className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'quizzes',
      label: 'Quiz System',
      icon: <HelpCircle className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'monitoring',
      label: 'Live Proctoring',
      icon: <Activity className="w-4 h-4 shrink-0" />,
      badge: onlineStudentsCount > 0 ? onlineStudentsCount : undefined,
      badgeClass: 'bg-emerald-300 text-black font-bold',
    },
    {
      id: 'absence',
      label: 'Attendance',
      icon: <CalendarCheck2 className={`w-4 h-4 shrink-0 ${activeTab === 'absence' ? 'text-black' : 'text-cyan-300'}`} />,
      badge: pendingAbsenceCount > 0 ? pendingAbsenceCount : undefined,
      badgeClass: 'bg-amber-300 text-black font-bold tabular-nums',
    },
    {
      id: 'scores',
      label: 'Download Scores',
      icon: <Download className={`w-4 h-4 shrink-0 ${activeTab === 'scores' ? 'text-black' : 'text-emerald-300'}`} />,
    },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeTab);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 text-black">
      <div className="flex flex-col lg:flex-row gap-6 items-start">

        {/* Left Sidebar Navigation Modules — Dark Blue Theme with Light Blue + Black Selected State */}
        <aside className="w-full lg:w-64 xl:w-72 shrink-0 lg:sticky lg:top-20 bg-[#0b1f3a] border border-blue-900 rounded-2xl p-3 shadow-md">
          <button
            type="button"
            onClick={() => setIsMobileNavOpen((prev) => !prev)}
            className="w-full lg:hidden flex items-center justify-between px-3 py-2 rounded-xl bg-sky-200 border border-sky-300 text-xs font-bold text-black cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {activeNavItem?.icon}
              <span>{activeNavItem?.label || 'Dashboard Modules'}</span>
            </span>
            <span className="text-[11px] text-blue-950 font-bold">
              {isMobileNavOpen ? 'Hide Menu' : 'All Modules'}
            </span>
          </button>

          <div className="hidden lg:flex items-center justify-between px-3 pt-1 pb-2.5 mb-2 border-b border-blue-800/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
              Faculty Modules
            </span>
            <span className="text-[10px] font-mono font-bold text-black bg-sky-200 border border-sky-300 px-2 py-0.5 rounded-full">
              {user.branch || 'ISE'}
            </span>
          </div>

          <nav
            aria-label="Faculty dashboard modules"
            className={`${isMobileNavOpen ? 'flex mt-2.5' : 'hidden'} lg:flex flex-col gap-1 text-xs font-semibold`}
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setActiveTab(item.id);
                    setIsMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition cursor-pointer text-left ${
                    isActive
                      ? item.activeClass || 'bg-sky-200 text-black border-sky-300 shadow-sm font-bold'
                      : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    {item.icon}
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge !== undefined && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-mono shrink-0 ${
                        isActive ? 'bg-blue-950 text-white' : item.badgeClass || 'bg-blue-900 text-blue-100'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Right Main Content Column */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Top Banner — Dark Blue Console Theme */}
          <div className="bg-[#0b1f3a] border border-blue-900 rounded-2xl p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4 text-white">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-xl font-extrabold text-white">Faculty Laboratory Control Console</h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-200 text-black border border-sky-300">
                  {user.branch || 'ISE'} Department
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-1">
                Welcome back, <strong className="text-white">{user.name}</strong> • Faculty ID: <span className="font-mono text-sky-200 font-semibold">{user.facultyId || 'FAC-ISE-001'}</span>
              </p>
            </div>

            <div className="flex items-center gap-2.5">
              <NotificationBell
                role={user.role}
                onNewNotification={() => {
                  setAbsenceRefreshSignal((s) => s + 1);
                  api
                    .getFacultyLabAbsenceRequests()
                    .then((res) => setPendingAbsenceCount(res.counts?.pending || 0))
                    .catch(() => {});
                }}
                onRequestUpdated={() => {
                  setAbsenceRefreshSignal((s) => s + 1);
                  api
                    .getFacultyLabAbsenceRequests()
                    .then((res) => setPendingAbsenceCount(res.counts?.pending || 0))
                    .catch(() => {});
                }}
              />

              <button
                onClick={() => setShowJudge0Modal(true)}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-200 hover:bg-sky-100 border border-sky-300 text-black text-xs font-bold transition cursor-pointer"
              >
                <Cpu className="w-3.5 h-3.5 text-blue-950" />
                <span>Judge0 Settings</span>
              </button>
            </div>
          </div>

          {/* Render Current View */}
          <div>
            {activeTab === 'overview' && (
              <div className="space-y-6">
            
            {/* 4 Stats Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-500 text-xs">
                  <span>Active Lab Works</span>
                  <FileCode2 className="w-4 h-4 text-blue-600" />
                </div>
                <div className="text-2xl font-extrabold text-black font-mono">
                  {assignments.length}
                </div>
                <div className="text-[11px] text-slate-700">
                  Java, Python, C, C++, SQL
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-700 text-xs font-medium">
                  <span>Student Submissions</span>
                  <CheckCheck className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-black font-mono">
                  {totalSubmissions}
                </div>
                <div className="text-[11px] text-slate-700">
                  {totalEvaluated} Evaluated • {pendingEvaluations} Pending
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2">
                <div className="flex items-center justify-between text-slate-700 text-xs font-medium">
                  <span>Students Online Now</span>
                  <Radio className="w-4 h-4 text-emerald-600" />
                </div>
                <div className="text-2xl font-extrabold text-black font-mono">
                  {onlineStudentsCount}
                </div>
                <div className="text-[11px] text-slate-700">
                  {liveStudents.length} Total Enrolled
                </div>
              </div>

              <div
                onClick={() => setActiveTab('scores')}
                className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 space-y-2 cursor-pointer transition"
              >
                <div className="flex items-center justify-between text-slate-700 text-xs font-medium">
                  <span>Export Student Scores</span>
                  <Download className="w-4 h-4 text-blue-900" />
                </div>
                <div className="text-2xl font-extrabold text-black font-mono">
                  CSV
                </div>
                <div className="text-[11px] text-slate-700">
                  Filter by Branch, Sem &amp; Batch &rarr;
                </div>
              </div>
            </div>

            {/* Quick Actions & Recent Labs Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              
              <div className="lg:col-span-2 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-xs font-bold text-black uppercase tracking-wider flex items-center gap-2">
                    <FileCode2 className="w-4 h-4 text-blue-900" />
                    Published Laboratory Programs
                  </h3>
                  <button
                    onClick={() => setActiveTab('assign')}
                    className="text-xs text-blue-900 hover:text-blue-700 font-bold cursor-pointer"
                  >
                    View All & Assign &rarr;
                  </button>
                </div>

                <div className="space-y-3">
                  {assignments.length === 0 ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-700">
                      No laboratory programs assigned yet. Click <span className="text-blue-900 font-bold">View All &amp; Assign</span> to create your first lab.
                    </div>
                  ) : (
                    assignments.slice(0, 3).map(a => (
                      <div key={a.id} className="bg-slate-50 border border-slate-200 p-3.5 rounded-xl flex items-center justify-between gap-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-xs font-bold text-black bg-sky-200 border border-sky-300 px-2 py-0.5 rounded">
                              Lab {a.lab_number}
                            </span>
                            <span className="text-xs font-bold text-black">{a.title}</span>
                          </div>
                          <p className="text-[11px] text-slate-700 mt-0.5">
                            {a.subject} • {a.branch} Sem {a.semester} • Max Marks: {a.max_marks}
                          </p>
                        </div>

                        <button
                          onClick={() => setActiveTab('submissions')}
                          className="px-3 py-1.5 rounded-lg bg-sky-200 hover:bg-sky-300 text-black border border-sky-300 text-xs font-bold cursor-pointer shrink-0 transition"
                        >
                          Submissions ({a.submitted_count || 0})
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Live Proctoring Quick Card */}
              <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                  <h3 className="text-xs font-bold text-black uppercase tracking-wider flex items-center gap-2">
                    <Activity className="w-4 h-4 text-blue-900" />
                    Student Status Feed
                  </h3>
                  <button
                    onClick={() => setActiveTab('monitoring')}
                    className="text-xs text-blue-900 hover:text-blue-700 font-bold cursor-pointer"
                  >
                    Details &rarr;
                  </button>
                </div>

                <div className="space-y-2">
                  {liveStudents.length === 0 ? (
                    <div className="bg-slate-50 border border-slate-200 rounded-xl p-6 text-center text-xs text-slate-700">
                      No registered students yet. Students will appear here once they register.
                    </div>
                  ) : (
                    liveStudents.slice(0, 5).map(st => (
                      <div key={st.usn} className="flex items-center justify-between p-2 rounded-lg bg-slate-50 border border-slate-200 text-xs">
                        <div>
                          <span className="font-semibold text-black block">{st.name}</span>
                          <span className="text-[10px] font-mono text-slate-700">{st.usn} • {st.branch}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          st.liveStatus === 'Active'
                            ? 'bg-emerald-100 text-emerald-800'
                            : st.liveStatus === 'Idle'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-black'
                        }`}>
                          {st.liveStatus}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

            </div>

          </div>
        )}

        {activeTab === 'performance' && (
          <PerformanceAnalysisView key="perf-students" initialSubTab="students" />
        )}

        {activeTab === 'records' && (
          <PerformanceAnalysisView key="perf-records" initialSubTab="records" />
        )}

        {activeTab === 'assign' && (
          <AssignLabView onAssignmentCreated={loadData} />
        )}

        {activeTab === 'submissions' && (
          <SubmissionsView assignments={assignments} />
        )}

        {activeTab === 'enrollment' && (
          <StudentEnrollmentView />
        )}

        {activeTab === 'quizzes' && (
          <QuizManagementView />
        )}

        {activeTab === 'monitoring' && (
          <LiveMonitoringView />
        )}

        {activeTab === 'absence' && (
          <AttendanceManagementView
            externalRefreshSignal={absenceRefreshSignal}
            onCountsChanged={(c) => setPendingAbsenceCount(c.pending)}
          />
        )}

        {activeTab === 'scores' && (
          <ScoreExportView />
        )}
          </div>
        </div>
      </div>

      {/* Judge0 Settings Modal */}
      <Judge0SettingsModal
        isOpen={showJudge0Modal}
        onClose={() => setShowJudge0Modal(false)}
      />

    </div>
  );
};
