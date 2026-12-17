import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.ts';
import { FacultyAbsenceAssignmentItem, FacultyAbsenceCatalogResponse } from '../../types.ts';
import {
  X,
  FileCode2,
  HelpCircle,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Send
} from 'lucide-react';

interface AssignAbsenceWorkModalProps {
  isOpen: boolean;
  studentName: string;
  studentUsn: string;
  absenceDate?: string;
  subjectName?: string;
  absenceRequestId?: string | null;
  attendanceId?: string | null;
  onClose: () => void;
  onAssigned?: (message: string) => void;
}

export const AssignAbsenceWorkModal: React.FC<AssignAbsenceWorkModalProps> = ({
  isOpen,
  studentName,
  studentUsn,
  absenceDate,
  subjectName,
  absenceRequestId = null,
  attendanceId = null,
  onClose,
  onAssigned,
}) => {
  const [catalog, setCatalog] = useState<FacultyAbsenceCatalogResponse>({ labs: [], quizzes: [] });
  const [existingItems, setExistingItems] = useState<FacultyAbsenceAssignmentItem[]>([]);
  const [itemType, setItemType] = useState<'lab' | 'quiz'>('lab');
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [startQuizNow, setStartQuizNow] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadData = async () => {
    if (!isOpen || !studentUsn) return;
    setLoading(true);
    setError(null);
    try {
      const [catRes, existingRes] = await Promise.all([
        api.getFacultyAbsenceCatalog(),
        api.getFacultyAbsenceAssignments({ studentUsn }),
      ]);
      setCatalog(catRes || { labs: [], quizzes: [] });
      setExistingItems(existingRes.assignments || []);

      if (itemType === 'lab' && catRes.labs.length > 0) {
        setSelectedItemId((curr) => curr || catRes.labs[0].id);
      } else if (itemType === 'quiz' && catRes.quizzes.length > 0) {
        setSelectedItemId((curr) => curr || catRes.quizzes[0].id);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load labs and quizzes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setSuccess(null);
      setError(null);
      setNote('');
      loadData();
    }
  }, [isOpen, studentUsn]);

  useEffect(() => {
    if (itemType === 'lab') {
      setSelectedItemId(catalog.labs[0]?.id || '');
    } else {
      setSelectedItemId(catalog.quizzes[0]?.id || '');
    }
  }, [itemType, catalog.labs.length, catalog.quizzes.length]);

  if (!isOpen) return null;

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      setError(`Please select a ${itemType === 'lab' ? 'Lab Program' : 'Quiz'} to assign.`);
      return;
    }
    setSubmitting(true);
    setError(null);
    setSuccess(null);
    try {
      const res = await api.assignAbsenceWork({
        studentUsn,
        itemType,
        itemId: selectedItemId,
        absenceRequestId,
        attendanceId,
        absenceDate: absenceDate || new Date().toISOString().split('T')[0],
        subjectName: subjectName || undefined,
        note: note.trim() || undefined,
        startQuizNow: itemType === 'quiz' ? startQuizNow : false,
      });
      setSuccess(res.message);
      setNote('');
      await loadData();
      if (onAssigned) onAssigned(res.message);
    } catch (err: any) {
      setError(err.message || 'Failed to assign work for absence.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (id: string) => {
    setRemovingId(id);
    setError(null);
    try {
      await api.deleteAbsenceAssignment(id);
      await loadData();
      if (onAssigned) onAssigned('Removed absence assignment.');
    } catch (err: any) {
      setError(err.message || 'Failed to remove absence assignment.');
    } finally {
      setRemovingId(null);
    }
  };

  const activeList = itemType === 'lab' ? catalog.labs : catalog.quizzes;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl bg-white border border-slate-300 rounded-2xl shadow-2xl overflow-hidden my-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Assign Lab or Quiz for Absence</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Student: <strong className="text-slate-900">{studentName}</strong> ({studentUsn})
              {absenceDate ? ` • Absence Date: ${absenceDate}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto text-xs">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{success}</span>
            </div>
          )}

          {/* Type Selector */}
          <form onSubmit={handleAssign} className="space-y-4">
            <div className="grid grid-cols-2 gap-1.5 bg-[#0b1f3a] p-1.5 rounded-xl border border-blue-900">
              <button
                type="button"
                onClick={() => setItemType('lab')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border font-bold transition cursor-pointer ${
                  itemType === 'lab'
                    ? 'bg-sky-200 border-sky-300 text-black shadow-2xs'
                    : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
                }`}
              >
                <FileCode2 className={`w-4 h-4 ${itemType === 'lab' ? 'text-blue-900' : 'text-sky-300'}`} />
                <span>Assign Lab Program ({catalog.labs.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setItemType('quiz')}
                className={`flex items-center justify-center gap-2 py-2 px-3 rounded-lg border font-bold transition cursor-pointer ${
                  itemType === 'quiz'
                    ? 'bg-sky-200 border-sky-300 text-black shadow-2xs'
                    : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
                }`}
              >
                <HelpCircle className={`w-4 h-4 ${itemType === 'quiz' ? 'text-blue-900' : 'text-sky-300'}`} />
                <span>Assign Quiz ({catalog.quizzes.length})</span>
              </button>
            </div>

            {loading ? (
              <div className="p-4 text-center text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading available labs and quizzes...</span>
              </div>
            ) : activeList.length === 0 ? (
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-500 text-center">
                No published {itemType === 'lab' ? 'Lab Programs' : 'Quizzes'} available yet. Create and publish one in{' '}
                <strong className="text-slate-800">
                  {itemType === 'lab' ? 'Assign Lab Works' : 'Quiz Management'}
                </strong>{' '}
                first.
              </div>
            ) : (
              <>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Select {itemType === 'lab' ? 'Published Lab Program' : 'Published Quiz'} *
                  </label>
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 focus:outline-none focus:border-blue-500"
                  >
                    {itemType === 'lab'
                      ? catalog.labs.map((l) => (
                          <option key={l.id} value={l.id}>
                            Lab {l.lab_number}: {l.title} ({l.subject} • {l.branch} Sem {l.semester} • {l.max_marks}m)
                          </option>
                        ))
                      : catalog.quizzes.map((q) => (
                          <option key={q.id} value={q.id}>
                            {q.title} ({q.branch} Sem {q.semester} • {q.total_marks}m • {q.duration_minutes}m)
                            {q.is_ended ? ' [Ended]' : q.is_started ? ' [Live]' : ' [Waiting Start]'}
                          </option>
                        ))}
                  </select>
                </div>

                {itemType === 'quiz' && (
                  <label className="flex items-center gap-2 bg-pink-50 border border-pink-200 rounded-xl p-3 cursor-pointer text-pink-800">
                    <input
                      type="checkbox"
                      checked={startQuizNow}
                      onChange={(e) => setStartQuizNow(e.target.checked)}
                      className="accent-pink-400"
                    />
                    <span>Start this quiz immediately so the student can attempt it right away</span>
                  </label>
                )}

                <div>
                  <label className="block font-semibold text-slate-700 mb-1.5">
                    Note for Student (Optional)
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="e.g. Complete this makeup task for your missed lab session"
                    className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3.5 py-2.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting || !selectedItemId}
                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-bold shadow-md shadow-blue-600/25 transition cursor-pointer"
                  >
                    {submitting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                    <span>Assign to Student&apos;s Absence Tab</span>
                  </button>
                </div>
              </>
            )}
          </form>

          {/* Already Assigned Makeup Work */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Currently Assigned for {studentName}&apos;s Absence ({existingItems.length})
            </h4>
            {existingItems.length === 0 ? (
              <p className="text-slate-500 italic">No labs or quizzes assigned for absence yet.</p>
            ) : (
              <div className="space-y-2">
                {existingItems.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                            item.item_type === 'lab'
                              ? 'bg-blue-100 text-blue-700 border border-blue-200'
                              : 'bg-pink-100 text-pink-800 border border-pink-200'
                          }`}
                        >
                          {item.item_type === 'lab' ? 'Lab' : 'Quiz'}
                        </span>
                        <span className="font-bold text-slate-900 truncate">{item.item_title}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        {item.item_meta}
                        {item.absence_date ? ` • Absence: ${item.absence_date}` : ''}
                        {item.note ? ` • "${item.note}"` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={removingId === item.id}
                      onClick={() => handleRemove(item.id)}
                      className="p-1.5 rounded-lg bg-white hover:bg-rose-50 text-slate-500 hover:text-rose-700 border border-slate-300 hover:border-rose-300 transition cursor-pointer shrink-0"
                      title="Remove absence assignment"
                    >
                      {removingId === item.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
