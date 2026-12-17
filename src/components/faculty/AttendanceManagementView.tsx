import React, { useState, useEffect } from 'react';
import {
  ALL_BRANCHES,
  ALL_SEMESTERS,
  ALL_BATCHES,
  AttendanceRosterStudent,
  AttendanceScheduledAssignment,
  LabLockSchedule,
} from '../../types.ts';
import { api } from '../../services/api.ts';
import { getLockRuleLifecycleStatus } from '../../utils/schedule.ts';
import { LabAbsenceRequestsView } from './LabAbsenceRequestsView.tsx';
import {
  CalendarCheck2,
  Calendar,
  Users,
  Lock,
  Unlock,
  CheckCircle2,
  XCircle,
  Save,
  Loader2,
  AlertCircle,
  Clock,
  ClipboardList,
  ShieldAlert,
  RotateCcw,
  Trash2,
  BookPlus
} from 'lucide-react';
import { AssignAbsenceWorkModal } from './AssignAbsenceWorkModal.tsx';
import { FacultyAbsenceAssignmentItem } from '../../types.ts';

interface AttendanceManagementViewProps {
  externalRefreshSignal?: number;
  onCountsChanged?: (counts: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  }) => void;
}

function getTodayLocalDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const HOURS_24 = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, '0'));
const MINUTES_60 = Array.from({ length: 60 }, (_, i) => String(i).padStart(2, '0'));

export const AttendanceManagementView: React.FC<AttendanceManagementViewProps> = ({
  externalRefreshSignal = 0,
  onCountsChanged,
}) => {
  const [subTab, setSubTab] = useState<'attendance' | 'requests'>('attendance');
  const [pendingRequestCount, setPendingRequestCount] = useState<number>(0);

  // Filters
  const [branch, setBranch] = useState<string>('all');
  const [semester, setSemester] = useState<string>('all');
  const [batch, setBatch] = useState<string>('all');
  const [attendanceDate, setAttendanceDate] = useState<string>(() => getTodayLocalDateStr());
  const [assignmentId, setAssignmentId] = useState<string>('SESSION');

  // Roster data
  const [students, setStudents] = useState<AttendanceRosterStudent[]>([]);
  const [scheduledAssignments, setScheduledAssignments] = useState<AttendanceScheduledAssignment[]>([]);
  const [selectedAssignment, setSelectedAssignment] = useState<AttendanceScheduledAssignment | null>(null);
  const [availableBatches, setAvailableBatches] = useState<string[]>(ALL_BATCHES);
  const [lockSchedules, setLockSchedules] = useState<LabLockSchedule[]>([]);

  // Date & Time-Slot Lock Schedule inputs
  const [lockDate, setLockDate] = useState<string>(() => getTodayLocalDateStr());
  const [lockStartHour, setLockStartHour] = useState<string>('09');
  const [lockStartMin, setLockStartMin] = useState<string>('00');
  const [lockEndHour, setLockEndHour] = useState<string>('11');
  const [lockEndMin, setLockEndMin] = useState<string>('00');
  const [lockReason, setLockReason] = useState<string>('');
  const [isSchedulingLock, setIsSchedulingLock] = useState<boolean>(false);
  const [deletingScheduleId, setDeletingScheduleId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  // Local editable attendance & lock state keyed by USN
  const [draftStatuses, setDraftStatuses] = useState<Record<string, 'Present' | 'Absent'>>({});
  const [draftLocks, setDraftLocks] = useState<Record<string, boolean>>({});
  const [draftRemarks, setDraftRemarks] = useState<Record<string, string>>({});

  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isTogglingLabLock, setIsTogglingLabLock] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [absenceWorkByUsn, setAbsenceWorkByUsn] = useState<Record<string, FacultyAbsenceAssignmentItem[]>>({});
  const [assignModalStudent, setAssignModalStudent] = useState<AttendanceRosterStudent | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, []);

  const loadRoster = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [res, makeupRes] = await Promise.all([
        api.getAttendanceRoster({
          branch,
          semester,
          batch,
          date: attendanceDate,
          assignmentId,
        }),
        api.getFacultyAbsenceAssignments().catch(() => ({ assignments: [] as FacultyAbsenceAssignmentItem[] }))
      ]);

      const grouped: Record<string, FacultyAbsenceAssignmentItem[]> = {};
      for (const item of makeupRes.assignments || []) {
        const key = item.student_usn.toUpperCase();
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
      }
      setAbsenceWorkByUsn(grouped);

      const fetchedStudents = res.students || [];
      setStudents(fetchedStudents);
      setScheduledAssignments(res.scheduledAssignments || []);
      setSelectedAssignment(res.selectedAssignment || null);
      setLockSchedules(res.lockSchedules || []);

      const mergedBatches = Array.from(new Set([...ALL_BATCHES, ...(res.availableBatches || [])])).sort();
      setAvailableBatches(mergedBatches);

      // If selected assignment no longer matches filter, keep if valid else fallback to SESSION
      if (
        assignmentId !== 'SESSION' &&
        !res.scheduledAssignments.some((a) => a.id === assignmentId) &&
        !res.selectedAssignment
      ) {
        setAssignmentId('SESSION');
      }

      const nextStatuses: Record<string, 'Present' | 'Absent'> = {};
      const nextLocks: Record<string, boolean> = {};
      const nextRemarks: Record<string, string> = {};
      for (const st of fetchedStudents) {
        const key = st.usn.toUpperCase();
        if (st.status === 'Present' || st.status === 'Absent') {
          nextStatuses[key] = st.status;
        }
        nextLocks[key] = st.status === 'Absent' ? Boolean(st.labLocked) : false;
        nextRemarks[key] = st.remarks || '';
      }
      setDraftStatuses(nextStatuses);
      setDraftLocks(nextLocks);
      setDraftRemarks(nextRemarks);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to load student attendance roster.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadRoster();
  }, [branch, semester, batch, attendanceDate, assignmentId]);

  const handleSetStudentStatus = (usn: string, status: 'Present' | 'Absent') => {
    const key = usn.toUpperCase();
    setDraftStatuses((prev) => ({ ...prev, [key]: status }));
    // Lock ONLY when marked Absent; Present students are always unlocked
    setDraftLocks((prev) => ({ ...prev, [key]: status === 'Absent' }));
    setSuccessMsg(null);
  };

  const handleToggleStudentLock = (usn: string) => {
    const key = usn.toUpperCase();
    if (draftStatuses[key] !== 'Absent') {
      return;
    }
    setDraftLocks((prev) => ({ ...prev, [key]: !prev[key] }));
    setSuccessMsg(null);
  };

  const handleMarkAll = (status: 'Present' | 'Absent') => {
    const nextStatuses: Record<string, 'Present' | 'Absent'> = { ...draftStatuses };
    const nextLocks: Record<string, boolean> = { ...draftLocks };
    for (const st of students) {
      const key = st.usn.toUpperCase();
      nextStatuses[key] = status;
      nextLocks[key] = status === 'Absent';
    }
    setDraftStatuses(nextStatuses);
    setDraftLocks(nextLocks);
    setSuccessMsg(null);
  };

  const handleSaveAttendance = async (forceLockLab?: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);

    const entries = students
      .map((st) => {
        const key = st.usn.toUpperCase();
        const status = draftStatuses[key] || (draftLocks[key] ? 'Absent' : null);
        if (!status) return null;
        return {
          studentUsn: st.usn,
          status,
          labLocked: Boolean(draftLocks[key]),
          remarks: draftRemarks[key] || '',
        };
      })
      .filter((e): e is NonNullable<typeof e> => Boolean(e));

    if (entries.length === 0 && typeof forceLockLab !== 'boolean') {
      setErrorMsg('Please mark at least one student as Present or Absent before saving.');
      return;
    }

    setIsSaving(true);
    try {
      const res = await api.saveAttendance({
        date: attendanceDate,
        assignmentId,
        lockScheduledLab: typeof forceLockLab === 'boolean' ? forceLockLab : undefined,
        entries,
      });
      setSuccessMsg(res.message || 'Attendance and lab access locks saved successfully.');
      await loadRoster();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save attendance.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleToggleScheduledLabLock = async (targetAssignment: AttendanceScheduledAssignment) => {
    const nextLocked = !targetAssignment.is_locked;
    setIsTogglingLabLock(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.toggleAssignmentLock(targetAssignment.id, nextLocked);
      setSuccessMsg(res.message);
      await loadRoster();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to update scheduled lab lock.');
    } finally {
      setIsTogglingLabLock(false);
    }
  };

  const handleCreateLockSchedule = async () => {
    const slotStartTime = `${lockStartHour}:${lockStartMin}`;
    const slotEndTime = `${lockEndHour}:${lockEndMin}`;
    if (!lockDate) {
      setErrorMsg('Please select a lock date.');
      return;
    }
    if (slotStartTime === slotEndTime) {
      setErrorMsg('Lock start time and end time cannot be the same.');
      return;
    }

    setIsSchedulingLock(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.createLabLockSchedule({
        assignmentId,
        branch: selectedAssignment ? selectedAssignment.branch : branch,
        semester: selectedAssignment ? String(selectedAssignment.semester) : semester,
        batch,
        lockDate,
        slotStartTime,
        slotEndTime,
        timezoneOffset: new Date().getTimezoneOffset(),
        reason: lockReason.trim(),
      });
      setLockReason('');
      setSuccessMsg(res.message);
      await loadRoster();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to schedule date & slot lock.');
    } finally {
      setIsSchedulingLock(false);
    }
  };

  const handleDeleteLockSchedule = async (id: string) => {
    setDeletingScheduleId(id);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await api.deleteLabLockSchedule(id);
      setSuccessMsg(res.message);
      await loadRoster();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to remove scheduled lab lock.');
    } finally {
      setDeletingScheduleId(null);
    }
  };

  const presentCount = students.filter((s) => draftStatuses[s.usn.toUpperCase()] === 'Present').length;
  const absentCount = students.filter((s) => draftStatuses[s.usn.toUpperCase()] === 'Absent').length;
  const lockedCount = students.filter((s) => draftLocks[s.usn.toUpperCase()]).length;

  return (
    <div className="space-y-5">
      {/* Main Section Heading: Attendance */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-black flex items-center gap-2">
            <CalendarCheck2 className="w-5 h-5 text-blue-900" />
            <span>Attendance</span>
          </h2>
          <p className="text-xs text-slate-700 mt-0.5">
            Select Branch, Semester, and Batch to mark Present / Absent for registered students, lock scheduled lab access, and review absence permission requests.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#0b1f3a] p-1.5 rounded-xl border border-blue-900 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setSubTab('attendance')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg border transition cursor-pointer ${
              subTab === 'attendance'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Student Attendance &amp; Lab Lock</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('requests')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg border transition cursor-pointer ${
              subTab === 'requests'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>Absence Permission Requests</span>
            {pendingRequestCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-300 text-black text-[10px] font-mono font-bold tabular-nums">
                {pendingRequestCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {subTab === 'requests' ? (
        <LabAbsenceRequestsView
          externalRefreshSignal={externalRefreshSignal}
          onCountsChanged={(c) => {
            setPendingRequestCount(c.pending);
            if (onCountsChanged) onCountsChanged(c);
          }}
        />
      ) : (
        <div className="space-y-5">
          {/* Cohort Filter Bar (Branch, Semester, Batch, Date, Scheduled Lab) */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-lg">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                <Users className="w-4 h-4 text-cyan-600" />
                <span>Filter Registered Students &amp; Scheduled Lab Session</span>
              </h3>
              <button
                type="button"
                onClick={() => {
                  setBranch('all');
                  setSemester('all');
                  setBatch('all');
                  setAssignmentId('SESSION');
                  setAttendanceDate(getTodayLocalDateStr());
                }}
                className="flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset Filters</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Branch</label>
                <select
                  aria-label="Select Branch"
                  value={branch}
                  onChange={(e) => setBranch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Branches</option>
                  {ALL_BRANCHES.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.id}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Semester</label>
                <select
                  aria-label="Select Semester"
                  value={semester}
                  onChange={(e) => setSemester(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Semesters</option>
                  {ALL_SEMESTERS.map((s) => (
                    <option key={s} value={String(s)}>
                      Semester {s}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Batch</label>
                <select
                  aria-label="Select Batch"
                  value={batch}
                  onChange={(e) => setBatch(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="all">All Batches</option>
                  {availableBatches.map((bt) => (
                    <option key={bt} value={bt}>
                      Batch {bt}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Attendance Date</label>
                <input
                  type="date"
                  aria-label="Attendance Date"
                  value={attendanceDate}
                  onChange={(e) => setAttendanceDate(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Scheduled Lab Session</label>
                <select
                  aria-label="Select Scheduled Lab"
                  value={assignmentId}
                  onChange={(e) => setAssignmentId(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-cyan-500"
                >
                  <option value="SESSION">All Labs Scheduled Today (Session)</option>
                  {scheduledAssignments.map((a) => (
                    <option key={a.id} value={a.id}>
                      Lab {a.lab_number}: {a.title} ({a.slot_start_time || '00:00'}–{a.slot_end_time || '23:59'}) {a.is_locked ? '[LOCKED]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Scheduled Lab Lock Bar (Instant Toggle + Date & Time-Slot Scheduler) */}
            <div className="pt-3 border-t border-slate-200 space-y-4">
              {scheduledAssignments.length > 0 && (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4 text-amber-600" />
                      <span>Teacher Lab Access Lock (Applies ONLY to students marked Absent)</span>
                    </span>
                  </div>

                  {selectedAssignment ? (
                    <div
                      className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-3 ${
                        selectedAssignment.is_locked
                          ? 'bg-rose-50 border-rose-300'
                          : 'bg-slate-50 border-slate-200'
                      }`}
                    >
                      <div className="space-y-0.5 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-blue-600">Lab {selectedAssignment.lab_number}</span>
                          <span className="font-bold text-slate-900">{selectedAssignment.title}</span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                              selectedAssignment.is_locked
                                ? 'bg-rose-100 text-rose-700 border border-rose-300'
                                : 'bg-emerald-100 text-emerald-700 border border-emerald-300'
                            }`}
                          >
                            {selectedAssignment.is_locked ? 'Lab Locked by Teacher' : 'Lab Open in Slot'}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center gap-2">
                          <Clock className="w-3 h-3 text-cyan-600" />
                          <span>
                            Scheduled Slot: {selectedAssignment.assigned_date} • {selectedAssignment.slot_start_time || '00:00'} – {selectedAssignment.slot_end_time || '23:59'}
                          </span>
                        </p>
                      </div>

                      <button
                        type="button"
                        disabled={isTogglingLabLock}
                        onClick={() => handleToggleScheduledLabLock(selectedAssignment)}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer disabled:opacity-50 ${
                          selectedAssignment.is_locked
                            ? 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/30'
                            : 'bg-rose-600 hover:bg-rose-500 text-white shadow-md shadow-rose-600/30'
                        }`}
                      >
                        {selectedAssignment.is_locked ? (
                          <>
                            <Unlock className="w-3.5 h-3.5" />
                            <span>Unlock Scheduled Lab</span>
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5" />
                            <span>Lock Scheduled Lab</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {scheduledAssignments.map((a) => (
                        <div
                          key={a.id}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                            a.is_locked
                              ? 'bg-rose-50 border-rose-300'
                              : 'bg-slate-50 border-slate-200'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono font-bold text-blue-600 shrink-0">Lab {a.lab_number}</span>
                              <span className="font-semibold text-slate-900 truncate">{a.title}</span>
                            </div>
                            <span className="text-[11px] text-slate-500 font-mono">
                              {a.branch} Sem {a.semester} {a.batch && a.batch !== 'all' ? `• Batch ${a.batch}` : ''} • {a.slot_start_time || '00:00'}–{a.slot_end_time || '23:59'}
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isTogglingLabLock}
                            onClick={() => handleToggleScheduledLabLock(a)}
                            className={`shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer disabled:opacity-50 ${
                              a.is_locked
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-rose-600/90 hover:bg-rose-500 text-white'
                            }`}
                          >
                            {a.is_locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                            <span>{a.is_locked ? 'Unlock' : 'Lock Lab'}</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Schedule Lock by Specific Date & Time Slot */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                      <Calendar className="w-3.5 h-3.5 text-rose-600" />
                      <span>Schedule Lock for Specific Date &amp; Time Slot</span>
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Applies scheduled date &amp; 24-hour slot lock only for students marked <span className="text-rose-700 font-semibold">Absent</span> in{' '}
                      <span className="text-cyan-700 font-semibold">
                        {selectedAssignment
                          ? `Lab ${selectedAssignment.lab_number}: ${selectedAssignment.title}`
                          : `All Scheduled Labs (${branch === 'all' ? 'All Branches' : branch}, ${semester === 'all' ? 'All Sems' : `Sem ${semester}`}, ${batch === 'all' ? 'All Batches' : `Batch ${batch}`})`}
                      </span>.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end text-xs">
                  <div className="lg:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">Lock Date</label>
                    <input
                      type="date"
                      aria-label="Lock Date"
                      value={lockDate}
                      onChange={(e) => setLockDate(e.target.value)}
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Slot Start (24h)</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        aria-label="Lock Start Hour"
                        value={lockStartHour}
                        onChange={(e) => setLockStartHour(e.target.value)}
                        className="bg-white border border-slate-300 rounded-xl px-2 py-2 text-slate-900 font-mono focus:outline-none focus:border-rose-500"
                      >
                        {HOURS_24.map((h) => (
                          <option key={h} value={h}>{h}h</option>
                        ))}
                      </select>
                      <select
                        aria-label="Lock Start Minute"
                        value={lockStartMin}
                        onChange={(e) => setLockStartMin(e.target.value)}
                        className="bg-white border border-slate-300 rounded-xl px-2 py-2 text-slate-900 font-mono focus:outline-none focus:border-rose-500"
                      >
                        {MINUTES_60.map((m) => (
                          <option key={m} value={m}>{m}m</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="lg:col-span-2">
                    <label className="block font-semibold text-slate-700 mb-1">Slot End (24h)</label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <select
                        aria-label="Lock End Hour"
                        value={lockEndHour}
                        onChange={(e) => setLockEndHour(e.target.value)}
                        className="bg-white border border-slate-300 rounded-xl px-2 py-2 text-slate-900 font-mono focus:outline-none focus:border-rose-500"
                      >
                        {HOURS_24.map((h) => (
                          <option key={h} value={h}>{h}h</option>
                        ))}
                      </select>
                      <select
                        aria-label="Lock End Minute"
                        value={lockEndMin}
                        onChange={(e) => setLockEndMin(e.target.value)}
                        className="bg-white border border-slate-300 rounded-xl px-2 py-2 text-slate-900 font-mono focus:outline-none focus:border-rose-500"
                      >
                        {MINUTES_60.map((m) => (
                          <option key={m} value={m}>{m}m</option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="lg:col-span-3">
                    <label className="block font-semibold text-slate-700 mb-1">Reason (Optional)</label>
                    <input
                      type="text"
                      value={lockReason}
                      onChange={(e) => setLockReason(e.target.value)}
                      placeholder="e.g. Lab closed / exam prep"
                      className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-rose-500"
                    />
                  </div>

                  <div className="lg:col-span-2">
                    <button
                      type="button"
                      disabled={isSchedulingLock}
                      onClick={handleCreateLockSchedule}
                      className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white font-bold text-xs shadow-md shadow-rose-600/30 transition cursor-pointer"
                    >
                      {isSchedulingLock ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Lock className="w-3.5 h-3.5" />}
                      <span>{isSchedulingLock ? 'Locking...' : 'Lock Date & Slot'}</span>
                    </button>
                  </div>
                </div>

                {lockSchedules.length > 0 && (
                  <div className="pt-2 space-y-2">
                    <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      Scheduled Date &amp; Time-Slot Locks ({lockSchedules.length})
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                      {lockSchedules.map((rule) => {
                        const lifecycle = getLockRuleLifecycleStatus(rule, nowMs);
                        return (
                          <div
                            key={rule.id}
                            className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                              lifecycle === 'active'
                                ? 'bg-rose-50 border-rose-300'
                                : lifecycle === 'scheduled'
                                ? 'bg-amber-50 border-amber-200'
                                : 'bg-white border-slate-200 opacity-75'
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                                    lifecycle === 'active'
                                      ? 'bg-rose-100 text-rose-700 border border-rose-300'
                                      : lifecycle === 'scheduled'
                                      ? 'bg-amber-100 text-amber-700 border border-amber-300'
                                      : 'bg-slate-100 text-slate-500 border border-slate-300'
                                  }`}
                                >
                                  {lifecycle === 'active' ? 'Locked Now' : lifecycle === 'scheduled' ? 'Scheduled' : 'Ended'}
                                </span>
                                <span className="font-bold text-slate-900 truncate">
                                  {rule.assignmentTitle || (rule.assignment_id === 'SESSION' ? 'All Scheduled Labs' : rule.assignment_id)}
                                </span>
                              </div>
                              <div className="text-[11px] font-mono text-slate-700">
                                {rule.lock_date} • {rule.slot_start_time} – {rule.slot_end_time} (24h)
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {rule.branch === 'all' ? 'All Branches' : rule.branch} •{' '}
                                {rule.semester === 'all' ? 'All Sems' : `Sem ${rule.semester}`} •{' '}
                                {rule.batch === 'all' ? 'All Batches' : `Batch ${rule.batch}`}
                                {rule.reason ? ` • "${rule.reason}"` : ''}
                              </div>
                            </div>

                            <button
                              type="button"
                              disabled={deletingScheduleId === rule.id}
                              onClick={() => handleDeleteLockSchedule(rule.id)}
                              className="shrink-0 flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white hover:bg-rose-50 border border-slate-300 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                              title="Remove scheduled date & slot lock"
                            >
                              {deletingScheduleId === rule.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                              <span>Remove</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Feedback Banners */}
          {errorMsg && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {successMsg && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Registered Students Attendance Roster */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-3 text-xs">
                <span className="font-bold text-slate-900">
                  Registered Students ({students.length})
                </span>
                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono">
                  Present: {presentCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-mono">
                  Absent: {absentCount}
                </span>
                <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-700 border border-amber-200 font-mono">
                  Lab Locked: {lockedCount}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  disabled={students.length === 0 || isSaving}
                  onClick={() => handleMarkAll('Present')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 font-semibold transition cursor-pointer disabled:opacity-40"
                >
                  Mark All Present
                </button>
                <button
                  type="button"
                  disabled={students.length === 0 || isSaving}
                  onClick={() => handleMarkAll('Absent')}
                  className="px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 font-semibold transition cursor-pointer disabled:opacity-40"
                >
                  Mark All Absent &amp; Lock
                </button>
                <button
                  type="button"
                  disabled={students.length === 0 || isSaving}
                  onClick={() => handleSaveAttendance()}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold shadow-md shadow-cyan-600/30 transition cursor-pointer disabled:opacity-50"
                >
                  {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  <span>{isSaving ? 'Saving...' : 'Save Attendance & Lock'}</span>
                </button>
              </div>
            </div>

            {isLoading ? (
              <div className="p-12 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-cyan-600" />
                <span>Loading registered students...</span>
              </div>
            ) : students.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs space-y-2">
                <Users className="w-8 h-8 mx-auto text-slate-500" />
                <p className="text-slate-700 font-semibold">No registered students match the selected Branch, Semester, and Batch.</p>
                <p className="text-slate-500">Adjust filters above or wait for students in this cohort to register.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4">#</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">USN</th>
                      <th className="py-3 px-4">Branch / Sem / Batch</th>
                      <th className="py-3 px-4 text-center">Attendance</th>
                      <th className="py-3 px-4 text-center">Lab Access Lock</th>
                      <th className="py-3 px-4 text-right">Assign for Absence</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {students.map((st, idx) => {
                      const key = st.usn.toUpperCase();
                      const currentStatus = draftStatuses[key] || null;
                      const isAbsent = currentStatus === 'Absent';
                      const isLocked = isAbsent && Boolean(draftLocks[key]);
                      const assignedMakeup = absenceWorkByUsn[key] || [];

                      return (
                        <tr key={st.usn} className="hover:bg-slate-50 transition">
                          <td className="py-3 px-4 font-mono text-slate-500">{idx + 1}</td>
                          <td className="py-3 px-4">
                            <div className="font-bold text-slate-900">{st.name}</div>
                            <div className="text-[11px] text-slate-500">{st.email}</div>
                            {st.approvedAbsence && (
                              <span
                                title={st.absenceReason || 'Approved absence permission'}
                                className="inline-block mt-1 px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-semibold"
                              >
                                Approved Absence Permission ({st.absenceSubject})
                              </span>
                            )}
                            {assignedMakeup.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {assignedMakeup.map((m) => (
                                  <span
                                    key={m.id}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border ${
                                      m.item_type === 'lab'
                                        ? 'bg-blue-50 border-blue-200 text-blue-700'
                                        : 'bg-pink-50 border-pink-200 text-pink-800'
                                    }`}
                                  >
                                    {m.item_type === 'lab' ? 'Makeup Lab:' : 'Makeup Quiz:'} {m.item_title}
                                  </span>
                                ))}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-blue-700">{st.usn}</td>
                          <td className="py-3 px-4 text-slate-700">
                            <span className="font-semibold">{st.branch}</span> • Sem {st.semester} •{' '}
                            <span className="font-mono text-cyan-700">Batch {st.batch}</span>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center justify-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleSetStudentStatus(st.usn, 'Present')}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                                  currentStatus === 'Present'
                                    ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm shadow-emerald-600/30'
                                    : 'bg-slate-50 border-slate-300 text-slate-500 hover:text-emerald-700 hover:border-emerald-300'
                                }`}
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Present</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSetStudentStatus(st.usn, 'Absent')}
                                className={`flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                                  currentStatus === 'Absent'
                                    ? 'bg-rose-600 border-rose-500 text-white shadow-sm shadow-rose-600/30'
                                    : 'bg-slate-50 border-slate-300 text-slate-500 hover:text-rose-700 hover:border-rose-300'
                                }`}
                              >
                                <XCircle className="w-3.5 h-3.5" />
                                <span>Absent</span>
                              </button>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              disabled={!isAbsent}
                              onClick={() => handleToggleStudentLock(st.usn)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition ${
                                !isAbsent
                                  ? 'bg-slate-50 border-slate-200 text-slate-500 cursor-not-allowed opacity-70'
                                  : isLocked
                                  ? 'bg-rose-50 border-rose-300 text-rose-700 hover:bg-rose-50 cursor-pointer'
                                  : 'bg-slate-50 border-slate-300 text-slate-700 hover:border-slate-400 cursor-pointer'
                              }`}
                              title={
                                !isAbsent
                                  ? 'Only students marked Absent are locked from accessing the lab'
                                  : isLocked
                                  ? 'Student is marked Absent and lab access is locked'
                                  : 'Absent student manually unlocked by faculty'
                              }
                            >
                              {isLocked ? (
                                <>
                                  <Lock className="w-3.5 h-3.5 text-rose-600" />
                                  <span>Locked (Absent)</span>
                                </>
                              ) : (
                                <>
                                  <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                                  <span>Unlocked</span>
                                </>
                              )}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => setAssignModalStudent(st)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold transition cursor-pointer ${
                                isAbsent || st.approvedAbsence
                                  ? 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white shadow-sm shadow-blue-600/30'
                                  : 'bg-slate-50 hover:bg-slate-100 border-slate-300 text-slate-700'
                              }`}
                            >
                              <BookPlus className="w-3.5 h-3.5" />
                              <span>Assign Lab / Quiz</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      <AssignAbsenceWorkModal
        isOpen={Boolean(assignModalStudent)}
        studentName={assignModalStudent?.name || ''}
        studentUsn={assignModalStudent?.usn || ''}
        absenceDate={attendanceDate}
        subjectName={selectedAssignment?.subject || assignModalStudent?.absenceSubject || undefined}
        onClose={() => setAssignModalStudent(null)}
        onAssigned={(msg) => {
          setSuccessMsg(msg);
          loadRoster();
        }}
      />
    </div>
  );
};
