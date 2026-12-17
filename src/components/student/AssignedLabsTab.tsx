import React, { useState, useEffect } from 'react';
import { Assignment } from '../../types.ts';
import { evaluateScheduledLockRules } from '../../utils/schedule.ts';
import { 
  FileCode2, 
  Calendar, 
  Clock, 
  Award, 
  PlayCircle, 
  CheckCircle2, 
  AlertCircle,
  Code,
  CheckCheck,
  Lock
} from 'lucide-react';

interface AssignedLabsTabProps {
  assignments: Assignment[];
  onStartAssignment: (assignment: Assignment) => void;
  isLoading: boolean;
  onRefresh?: () => void;
}

export const AssignedLabsTab: React.FC<AssignedLabsTabProps> = ({
  assignments,
  onStartAssignment,
  isLoading,
  onRefresh
}) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 5_000);
    return () => clearInterval(timer);
  }, []);
  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-12 text-slate-500">
        <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mr-3" />
        <span>Loading assigned laboratory works...</span>
      </div>
    );
  }

  if (assignments.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-3">
        <FileCode2 className="w-12 h-12 text-slate-500 mx-auto" />
        <h3 className="text-base font-bold text-slate-900">No Assigned Lab Programs</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          You currently have no active laboratory programs assigned by your faculty for your branch and semester.
        </p>
      </div>
    );
  }

  const getStatusBadge = (status?: string) => {
    switch (status) {
      case 'Evaluated':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCheck className="w-3.5 h-3.5" />
            Evaluated
          </span>
        );
      case 'Submitted':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Submitted
          </span>
        );
      case 'In Progress':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" />
            In Progress
          </span>
        );
      case 'Late':
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
            <AlertCircle className="w-3.5 h-3.5" />
            Late Submission
          </span>
        );
      default:
        return (
          <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-300">
            <Clock className="w-3.5 h-3.5" />
            Pending
          </span>
        );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-900">Assigned Laboratory Works</h2>
          <p className="text-xs text-slate-500">
            Programs assigned by faculty specifically to your branch and semester.
          </p>
        </div>
        <div className="text-xs text-slate-500 font-medium">
          Total Assigned: <span className="text-slate-900 font-bold">{assignments.length}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {assignments.map((assignment) => {
          const scheduledLock = evaluateScheduledLockRules(assignment.scheduled_locks, nowMs);
          const isAbsentStudent = assignment.attendance_status === 'Absent';
          const isTeacherLocked = Boolean(isAbsentStudent && assignment.is_student_lab_locked);
          const isWorkOpen = !isTeacherLocked;
          const lockMessage = isTeacherLocked
            ? (scheduledLock.isLocked ? scheduledLock.reason : null) ||
              assignment.lock_reason ||
              'You are marked Absent and lab access is locked by your faculty for this scheduled session.'
            : '';

          return (
          <div
            key={assignment.id}
            className="bg-white border border-slate-200 hover:border-slate-300 rounded-2xl p-5 shadow-lg flex flex-col justify-between transition group"
          >
            <div className="space-y-3">
              {/* Header Badges */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded-lg bg-blue-100 text-blue-600 border border-blue-200 font-mono text-xs font-bold">
                    Lab {assignment.lab_number}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {assignment.subject}
                  </span>
                </div>
                {getStatusBadge(assignment.submission_status)}
              </div>

              {/* Title & Complete Problem Statement and Instructions */}
              <div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-700 transition">
                  {assignment.title}
                </h3>
                <div className="mt-2 space-y-2">
                  <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-xs text-slate-800 leading-relaxed font-sans whitespace-pre-wrap">
                    <span className="text-[10px] uppercase font-bold tracking-wider text-blue-600 block mb-1">Problem Statement:</span>
                    {assignment.problem_statement}
                  </div>
                  {assignment.instructions && (
                    <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-[11px] text-slate-700 leading-relaxed font-sans whitespace-pre-wrap">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-amber-600 block mb-1">Instructions & Guidelines:</span>
                      {assignment.instructions}
                    </div>
                  )}
                </div>
              </div>

              {/* Meta details */}
              <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500 pt-1">
                <div className="flex items-center gap-1.5">
                  <Code className="w-3.5 h-3.5 text-blue-600" />
                  <span>Languages:</span>
                  <span className="text-slate-800 font-semibold font-mono">
                    {assignment.permitted_languages.join(', ')}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Award className="w-3.5 h-3.5 text-amber-600" />
                  <span>Max Marks:</span>
                  <span className="text-slate-800 font-semibold">{assignment.max_marks} pts</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 text-slate-500" />
                  <span>Assigned:</span>
                  <span className="text-slate-700">{assignment.assigned_date}</span>
                </div>

                <div className="flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-rose-600" />
                  <span>Deadline:</span>
                  <span className="text-slate-700">{assignment.due_date}</span>
                </div>

                <div className="col-span-2 flex flex-wrap items-center justify-between gap-2 bg-slate-50 border border-slate-200 px-2.5 py-1.5 rounded-lg">
                  <div className="flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-cyan-600" />
                    <span>Slot (24h):</span>
                    <span className="text-cyan-700 font-mono font-semibold">
                      {assignment.slot_start_time || '00:00'} – {assignment.slot_end_time || '23:59'}
                    </span>
                  </div>
                  <span className="text-slate-700 font-semibold">
                    {assignment.batch && assignment.batch !== 'all' ? `Batch ${assignment.batch}` : 'All Batches'}
                  </span>
                </div>
              </div>

              {/* Evaluation Card if Evaluated */}
              {assignment.submission_status === 'Evaluated' && assignment.marks_obtained !== null && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between text-emerald-700 font-bold">
                    <span>Awarded Marks:</span>
                    <span>{assignment.marks_obtained} / {assignment.max_marks}</span>
                  </div>
                  {assignment.feedback && (
                    <p className="text-[11px] text-emerald-700 italic mt-0.5">
                      &quot;{assignment.feedback}&quot;
                    </p>
                  )}
                </div>
              )}
              {!isWorkOpen && (
                <div
                  className={`rounded-xl p-3 text-[11px] flex items-start gap-2 border ${
                    isTeacherLocked
                      ? 'bg-rose-50 border-rose-300 text-rose-700'
                      : 'bg-amber-50 border-amber-200 text-amber-700'
                  }`}
                >
                  <Lock className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${isTeacherLocked ? 'text-rose-600' : 'text-amber-600'}`} />
                  <span>{lockMessage}</span>
                </div>
              )}
            </div>

            {/* Action Button */}
            <div className="pt-4 mt-4 border-t border-slate-200 flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500 font-mono">
                Faculty: {assignment.faculty_name}
              </span>

              {isWorkOpen ? (
                <button
                  onClick={() => onStartAssignment(assignment)}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs shadow-md shadow-blue-600/30 transition cursor-pointer"
                >
                  <PlayCircle className="w-4 h-4" />
                  <span>
                    {assignment.submission_status === 'Evaluated'
                      ? 'Review Code in Workspace'
                      : assignment.submission_status === 'Submitted'
                      ? 'View / Update in Workspace'
                      : 'Start Assignment'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled
                  title={lockMessage}
                  className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 border border-slate-300 text-slate-500 font-bold text-xs cursor-not-allowed opacity-75"
                >
                  <Lock className="w-3.5 h-3.5 text-rose-600" />
                  <span>Locked by Faculty</span>
                </button>
              )}
            </div>
          </div>
          );
        })}
      </div>
    </div>
  );
};
