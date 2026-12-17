import React, { useState, useEffect, useRef } from 'react';
import { User, Assignment, Quiz, LabAbsenceRequest, AbsenceAssignedWorkItem, WorkspaceLockStatus } from '../../types.ts';
import { api } from '../../services/api.ts';
import { realtimeNotifications } from '../../services/realtime.ts';
import { 
  FileCode2, 
  Terminal, 
  HelpCircle,
  TrendingUp,
  User as UserIcon,
  Clock,
  CheckCircle2,
  ArrowRight,
  ExternalLink,
  Link2,
  Lock,
  Calendar,
  CalendarPlus,
  ClipboardList
} from 'lucide-react';
import { AssignedLabsTab } from './AssignedLabsTab.tsx';
import { CodingWorkspaceTab } from './CodingWorkspaceTab.tsx';
import { AssignedQuizzesTab } from './AssignedQuizzesTab.tsx';
import { MyProgressTab } from './MyProgressTab.tsx';
import { MyProfileTab } from './MyProfileTab.tsx';
import { LabAbsenceTab } from './LabAbsenceTab.tsx';
import { NotificationBell } from '../common/NotificationBell.tsx';
import { UnauthorizedAccess } from '../common/UnauthorizedAccess.tsx';

interface StudentDashboardProps {
  user: User;
}

export type StudentSection = 'labs' | 'workspace' | 'quizzes' | 'progress' | 'absence-apply' | 'absence-list' | 'profile';

export const StudentDashboard: React.FC<StudentDashboardProps> = ({ user }) => {
  // Strict Role Guard: Students only
  if (user.role !== 'student') {
    return <UnauthorizedAccess user={user} attemptedRole="student" />;
  }

  const [activeSection, setActiveSection] = useState<StudentSection>('labs');
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [workspaceLock, setWorkspaceLock] = useState<WorkspaceLockStatus | null>(null);
  const [quizzes, setQuizzes] = useState<Quiz[]>([]);
  const [absenceRequests, setAbsenceRequests] = useState<LabAbsenceRequest[]>([]);
  const [absenceAssignedWork, setAbsenceAssignedWork] = useState<AbsenceAssignedWorkItem[]>([]);
  const [currentAssignment, setCurrentAssignment] = useState<Assignment | null>(null);
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Background Heartbeat and Idle/Active Activity Tracker
  const lastActivityTimeRef = useRef<number>(Date.now());
  const activeSecondsAccumulator = useRef<number>(0);
  const idleSecondsAccumulator = useRef<number>(0);

  useEffect(() => {
    // Activity listener for keyboard and mouse
    const recordUserActivity = () => {
      lastActivityTimeRef.current = Date.now();
    };

    window.addEventListener('mousemove', recordUserActivity, { passive: true });
    window.addEventListener('keydown', recordUserActivity, { passive: true });
    window.addEventListener('mousedown', recordUserActivity, { passive: true });
    window.addEventListener('scroll', recordUserActivity, { passive: true });

    // Ticker every second to track active vs idle
    const ticker = setInterval(() => {
      const now = Date.now();
      const secondsSinceLastActivity = (now - lastActivityTimeRef.current) / 1000;
      if (secondsSinceLastActivity > 120) {
        idleSecondsAccumulator.current += 1;
      } else {
        activeSecondsAccumulator.current += 1;
      }
    }, 1000);

    // Periodic Heartbeat to server every 30 seconds
    const heartbeatTimer = setInterval(async () => {
      const active = activeSecondsAccumulator.current;
      const idle = idleSecondsAccumulator.current;
      activeSecondsAccumulator.current = 0;
      idleSecondsAccumulator.current = 0;

      const isCurrentlyIdle = (Date.now() - lastActivityTimeRef.current) / 1000 > 120;

      try {
        await api.sendHeartbeat({
          activeSeconds: active,
          idleSeconds: idle,
          isCurrentlyIdle
        });
      } catch (e) {
        // Silent background catch
      }
    }, 30000);

    return () => {
      window.removeEventListener('mousemove', recordUserActivity);
      window.removeEventListener('keydown', recordUserActivity);
      window.removeEventListener('mousedown', recordUserActivity);
      window.removeEventListener('scroll', recordUserActivity);
      clearInterval(ticker);
      clearInterval(heartbeatTimer);
    };
  }, []);

  const refreshAbsenceRequests = async () => {
    try {
      const res = await api.getMyLabAbsenceRequests();
      setAbsenceRequests(res.requests || []);
    } catch {
      // Silent catch
    }
  };

  const refreshAbsenceAssignedWork = async () => {
    try {
      const res = await api.getStudentAbsenceAssignedWork();
      setAbsenceAssignedWork(res.items || []);
    } catch {
      // Silent catch
    }
  };

  // Fetch initial assignments, quizzes, and lab absence requests/work
  const loadData = async () => {
    try {
      setIsLoading(true);
      const [assignRes, quizRes, absenceRes, absenceWorkRes] = await Promise.all([
        api.getAssignments(),
        api.getQuizzes().catch(() => ({ quizzes: [] as Quiz[] })),
        api.getMyLabAbsenceRequests().catch(() => ({ requests: [] as LabAbsenceRequest[] })),
        api.getStudentAbsenceAssignedWork().catch(() => ({ items: [] as AbsenceAssignedWorkItem[] }))
      ]);
      setAssignments(assignRes.assignments || []);
      setWorkspaceLock(assignRes.workspaceLock || null);
      setQuizzes(quizRes.quizzes || []);
      setAbsenceRequests(absenceRes.requests || []);
      setAbsenceAssignedWork(absenceWorkRes.items || []);

      // If no assignment selected yet and there are assignments, select the first one by default
      if (!currentAssignment && assignRes.assignments?.length > 0) {
        setCurrentAssignment(assignRes.assignments[0]);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const unsubscribe = realtimeNotifications.subscribe((event) => {
      if (event.type === 'quiz:status') {
        setQuizzes((prev) =>
          prev.map((q) =>
            q.id === event.quizId
              ? {
                  ...q,
                  is_started: event.isStarted,
                  is_ended: event.isEnded ?? false,
                  started_at: event.startedAt ?? q.started_at,
                  ended_at: event.endedAt ?? q.ended_at,
                }
              : q
          )
        );
        api
          .getQuizzes()
          .then((res) => setQuizzes(res.quizzes || []))
          .catch(() => {});
        refreshAbsenceAssignedWork();
      } else if (event.type === 'lab:access_updated') {
        api
          .getAssignments()
          .then((res) => {
            const list = res.assignments || [];
            setAssignments(list);
            setWorkspaceLock(res.workspaceLock || null);
            setCurrentAssignment((curr) =>
              curr ? list.find((a) => a.id === curr.id) || curr : curr
            );
          })
          .catch(() => {});
        refreshAbsenceAssignedWork();
      } else if (event.type === 'absence:work_assigned') {
        refreshAbsenceAssignedWork();
        api
          .getAssignments()
          .then((res) => {
            setAssignments(res.assignments || []);
            setWorkspaceLock(res.workspaceLock || null);
          })
          .catch(() => {});
        api
          .getQuizzes()
          .then((res) => setQuizzes(res.quizzes || []))
          .catch(() => {});
      } else if (event.type === 'notification:new') {
        refreshAbsenceAssignedWork();
      }
    });
    return () => unsubscribe();
  }, []);

  // When student clicks "Start Assignment" or opens lab from Section 1:
  const handleStartAssignment = (assignment: Assignment) => {
    setCurrentAssignment(assignment);
    setActiveSection('workspace'); // Automatically transitions to coding workspace
  };

  const handleOpenQuizFromDashboard = (quizId: string) => {
    setSelectedQuizId(quizId);
    setActiveSection('quizzes');
  };

  const [isMobileNavOpen, setIsMobileNavOpen] = useState<boolean>(false);

  const navItems: Array<{
    id: StudentSection;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
    badgeClass?: string;
    onClick?: () => void;
  }> = [
    {
      id: 'labs',
      label: '1. Assigned Lab Works',
      icon: <FileCode2 className="w-4 h-4 shrink-0" />,
      badge: assignments.length > 0 ? assignments.length : undefined,
      badgeClass: 'bg-blue-900 text-blue-100',
    },
    {
      id: 'workspace',
      label: '2. Coding Workspace',
      icon: <Terminal className="w-4 h-4 shrink-0" />,
      badge: currentAssignment ? `Lab ${currentAssignment.lab_number}` : undefined,
      badgeClass: 'bg-blue-900 text-sky-200',
    },
    {
      id: 'quizzes',
      label: '3. Assigned Quizzes',
      icon: <HelpCircle className="w-4 h-4 shrink-0" />,
      badge: quizzes.length > 0 ? quizzes.length : undefined,
      badgeClass: 'bg-blue-900 text-sky-200',
      onClick: () => {
        setSelectedQuizId(null);
        setActiveSection('quizzes');
      },
    },
    {
      id: 'progress',
      label: '4. My Progress',
      icon: <TrendingUp className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'absence-apply',
      label: 'Apply for Lab Absence Permission',
      icon: <CalendarPlus className="w-4 h-4 shrink-0" />,
    },
    {
      id: 'absence-list',
      label: 'Absence Labs & Quizzes',
      icon: <ClipboardList className="w-4 h-4 shrink-0" />,
      badge: absenceAssignedWork.length > 0 ? absenceAssignedWork.length : undefined,
      badgeClass: 'bg-blue-900 text-sky-200 tabular-nums',
    },
    {
      id: 'profile',
      label: 'My Profile',
      icon: <UserIcon className="w-4 h-4 shrink-0" />,
    },
  ];

  const activeNavItem = navItems.find((item) => item.id === activeSection);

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
            <span className="flex items-center gap-2 min-w-0">
              {activeNavItem?.icon}
              <span className="truncate">{activeNavItem?.label || 'Student Modules'}</span>
            </span>
            <span className="text-[11px] text-blue-950 font-bold shrink-0 ml-2">
              {isMobileNavOpen ? 'Hide Menu' : 'All Modules'}
            </span>
          </button>

          <div className="hidden lg:flex items-center justify-between px-3 pt-1 pb-2.5 mb-2 border-b border-blue-800/80">
            <span className="text-[11px] font-bold uppercase tracking-wider text-blue-200">
              Student Modules
            </span>
            <span className="text-[10px] font-mono font-bold text-black bg-sky-200 border border-sky-300 px-2 py-0.5 rounded-full">
              {user.branch} Sem {user.semester}
            </span>
          </div>

          <nav
            aria-label="Student dashboard modules"
            className={`${isMobileNavOpen ? 'flex mt-2.5' : 'hidden'} lg:flex flex-col gap-1 text-xs font-bold`}
          >
            {navItems.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    if (item.onClick) {
                      item.onClick();
                    } else {
                      setActiveSection(item.id);
                    }
                    setIsMobileNavOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl border transition cursor-pointer text-left ${
                    isActive
                      ? 'bg-sky-200 text-black border-sky-300 shadow-sm font-bold'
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
          {/* Student Portal Top Bar — Dark Blue Theme */}
          <div className="bg-[#0b1f3a] border border-blue-900 rounded-2xl px-5 py-4 shadow-md flex flex-wrap items-center justify-between gap-4 text-white">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-white truncate">
                  {activeNavItem?.label || 'Student Laboratory Portal'}
                </h1>
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-sky-200 text-black border border-sky-300 font-mono">
                  {user.usn}
                </span>
              </div>
              <p className="text-xs text-blue-200 mt-0.5">
                Welcome, <strong className="text-white">{user.name}</strong> • {user.branch} Semester {user.semester}
              </p>
            </div>

            <div className="flex items-center gap-2.5 ml-auto">
              <NotificationBell
                role={user.role}
                onNewNotification={(_notif, req) => {
                  if (req) {
                    setAbsenceRequests((prev) => {
                      const exists = prev.some((r) => r.id === req.id);
                      return exists ? prev.map((r) => (r.id === req.id ? req : r)) : [req, ...prev];
                    });
                  } else {
                    refreshAbsenceRequests();
                  }
                  refreshAbsenceAssignedWork();
                }}
                onRequestUpdated={(req) => {
                  setAbsenceRequests((prev) => prev.map((r) => (r.id === req.id ? req : r)));
                  refreshAbsenceAssignedWork();
                }}
              />
            </div>
          </div>

          {/* Render Active Section Component */}
          <div>
        {activeSection === 'labs' && (
          <div className="space-y-8">
            <AssignedLabsTab
              assignments={assignments}
              onStartAssignment={handleStartAssignment}
              isLoading={isLoading}
              onRefresh={loadData}
            />

            {/* Assigned Quizzes Overview directly on Student Dashboard */}
            {!isLoading && (
              <div className="space-y-4 pt-4 border-t border-slate-200">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-black flex items-center gap-2">
                      <HelpCircle className="w-5 h-5 text-blue-900" />
                      <span>Assigned Online Quizzes</span>
                    </h2>
                    <p className="text-xs text-slate-700">
                      Quizzes assigned by faculty for your branch, semester, and batch.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedQuizId(null);
                      setActiveSection('quizzes');
                    }}
                    className="flex items-center gap-1.5 text-xs font-bold text-black px-3 py-1.5 rounded-lg bg-sky-200 hover:bg-sky-300 border border-sky-300 transition cursor-pointer"
                  >
                    <span>Open Quizzes Section ({quizzes.length})</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                {quizzes.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-700">
                    No quizzes assigned yet for your branch, semester, or batch.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {quizzes.map((quiz) => {
                      const isAttempted = Boolean((quiz as any).attempt_id) || ((quiz as any).score !== undefined && (quiz as any).score !== null);
                      const score = (quiz as any).score;
                      const isEndedByFaculty = Boolean(quiz.is_ended);
                      const isStartedByFaculty = Boolean(quiz.is_started) && !isEndedByFaculty;
                      const isQuizAccessible = isAttempted || isStartedByFaculty;
                      const lockReasonMessage = isEndedByFaculty
                        ? 'This quiz has been ended by your faculty. Access is closed even if your time slot is still open.'
                        : 'Waiting for faculty to click Start Quiz. Student access opens only when faculty starts the quiz, even if your slot is allocated.';

                      return (
                        <div
                          key={quiz.id}
                          className="bg-white border border-slate-200 hover:border-blue-400 rounded-2xl p-5 shadow-lg flex flex-col justify-between space-y-4 transition"
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-200 text-black border border-sky-300 uppercase tracking-wider">
                                {quiz.branch} • Sem {quiz.semester} • {quiz.batch && quiz.batch !== 'all' ? `Batch ${quiz.batch}` : 'All Batches'}
                              </span>
                              {isAttempted ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3" /> Submitted ({score}/{quiz.total_marks})
                                </span>
                              ) : isEndedByFaculty ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-100 text-rose-700 border border-rose-200 flex items-center gap-1">
                                  <Lock className="w-3 h-3 text-rose-600" />
                                  Ended by Faculty
                                </span>
                              ) : !isStartedByFaculty ? (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                  <Lock className="w-3 h-3 text-amber-600" />
                                  Waiting for Faculty Start
                                </span>
                              ) : (
                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  Started • Open
                                </span>
                              )}
                            </div>

                            <h3 className="text-sm font-bold text-black">{quiz.title}</h3>
                            {quiz.instructions && (
                              <p className="text-xs text-slate-700 line-clamp-2">{quiz.instructions}</p>
                            )}

                            <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-700 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                              <div>
                                Total Marks: <strong className="text-black">{quiz.total_marks}</strong>
                              </div>
                              <div>
                                Time Limit: <strong className="text-black">{quiz.duration_minutes} Mins</strong>
                              </div>
                              {(quiz.questions_per_student ?? quiz.question_count ?? 0) > 0 && (
                                <div className="col-span-2">
                                  Questions: <strong className="text-black">{quiz.questions_per_student ?? quiz.question_count} Shuffled</strong>
                                </div>
                              )}
                              {(quiz.assigned_date || quiz.slot_start_time) && (
                                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200">
                                  <span className="flex items-center gap-1 text-blue-900 font-mono font-semibold">
                                    <Clock className="w-3 h-3 shrink-0" />
                                    {quiz.slot_start_time || '00:00'} – {quiz.slot_end_time || '23:59'} (24h)
                                  </span>
                                  {quiz.assigned_date && (
                                    <span className="flex items-center gap-1 text-slate-700 font-mono text-[10px]">
                                      <Calendar className="w-3 h-3 shrink-0" />
                                      {quiz.assigned_date}
                                      {quiz.due_date && quiz.due_date !== quiz.assigned_date ? ` → ${quiz.due_date}` : ''}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>

                            {quiz.question_link && isQuizAccessible && (
                              <a
                                href={quiz.question_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 border border-blue-200 text-xs text-blue-700 transition"
                              >
                                <span className="flex items-center gap-1.5 font-semibold truncate">
                                  <Link2 className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Question Link Attached</span>
                                </span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </a>
                            )}

                            {!isAttempted && !isQuizAccessible && (
                              <div
                                className={`rounded-xl p-2.5 text-[11px] flex items-start gap-2 border ${
                                  isEndedByFaculty
                                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                                    : 'bg-amber-50 border-amber-200 text-amber-700'
                                }`}
                              >
                                <Lock className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isEndedByFaculty ? 'text-rose-600' : 'text-amber-600'}`} />
                                <span>{lockReasonMessage}</span>
                              </div>
                            )}
                          </div>

                          <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                            <span className="text-[11px] text-slate-700">Faculty: {quiz.faculty_name}</span>

                            {!isQuizAccessible ? (
                              <button
                                type="button"
                                disabled
                                title={lockReasonMessage}
                                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-600 text-xs font-bold cursor-not-allowed opacity-75"
                              >
                                <Lock className={`w-3.5 h-3.5 ${isEndedByFaculty ? 'text-rose-600' : 'text-amber-600'}`} />
                                <span>{isEndedByFaculty ? 'Quiz Ended' : 'Waiting for Start'}</span>
                              </button>
                            ) : (quiz.question_count ?? 1) === 0 && quiz.question_link ? (
                              <a
                                href={quiz.question_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#0b1f3a] hover:bg-blue-900 text-white text-xs font-bold shadow-md transition"
                              >
                                <span>Open Question Link</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenQuizFromDashboard(quiz.id)}
                                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                                  isAttempted
                                    ? 'bg-sky-200 hover:bg-sky-300 text-black border border-sky-300'
                                    : 'bg-[#0b1f3a] hover:bg-blue-900 text-white border border-blue-900 shadow-sm'
                                }`}
                              >
                                <span>{isAttempted ? 'Review Quiz' : 'Start Quiz'}</span>
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeSection === 'workspace' && (
          <CodingWorkspaceTab
            currentAssignment={currentAssignment}
            workspaceLock={workspaceLock}
            onClearAssignment={() => {
              setCurrentAssignment(null);
              setActiveSection('labs');
            }}
            onSubmissionSuccess={() => {
              loadData();
              setActiveSection('progress');
            }}
          />
        )}

        {activeSection === 'quizzes' && (
          <AssignedQuizzesTab
            user={user}
            initialQuizId={selectedQuizId}
            onClearInitialQuiz={() => setSelectedQuizId(null)}
            onQuizUpdated={loadData}
          />
        )}

        {activeSection === 'progress' && (
          <MyProgressTab />
        )}

        {(activeSection === 'absence-apply' || activeSection === 'absence-list') && (
          <LabAbsenceTab
            mode={activeSection === 'absence-apply' ? 'apply' : 'list'}
            requests={absenceRequests}
            onRefreshRequests={refreshAbsenceRequests}
            assignedWork={absenceAssignedWork}
            onRefreshAssignedWork={refreshAbsenceAssignedWork}
            onStartAssignment={handleStartAssignment}
            onOpenQuiz={handleOpenQuizFromDashboard}
            onSwitchMode={(nextMode) =>
              setActiveSection(nextMode === 'apply' ? 'absence-apply' : 'absence-list')
            }
          />
        )}

        {activeSection === 'profile' && (
          <MyProfileTab
            user={user}
          />
        )}
          </div>
        </div>
      </div>

    </div>
  );
};
