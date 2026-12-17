import React, { useState, useEffect } from 'react';
import { api } from '../../services/api.ts';
import { 
  TrendingUp, 
  Search, 
  User, 
  FileCode2, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Copy, 
  Cpu, 
  Terminal, 
  Sparkles, 
  Eye, 
  ArrowRight, 
  Filter, 
  RefreshCw,
  ExternalLink,
  Upload,
  Save,
  BookOpen,
  FileSpreadsheet,
  Download
} from 'lucide-react';
import { RecordMarkStudent } from '../../types.ts';
import { downloadJournalMarksTemplateXlsx, parseExcelFileToRows } from '../../utils/excelSpreadsheets.ts';

interface PerformanceAnalysisViewProps {
  initialSubTab?: 'students' | 'assignments' | 'report' | 'records';
}

export const PerformanceAnalysisView: React.FC<PerformanceAnalysisViewProps> = ({
  initialSubTab = 'students'
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'students' | 'assignments' | 'report' | 'records'>(initialSubTab);
  const [overviewData, setOverviewData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  // Search & Filters for Student Performance Table
  const [studentSearch, setStudentSearch] = useState<string>('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');

  // Selected Assignment for Assignment Monitoring View
  const [selectedAssignmentId, setSelectedAssignmentId] = useState<string>('');

  // Individual Report State
  const [reportUsn, setReportUsn] = useState<string>('');
  const [reportData, setReportData] = useState<any>(null);
  const [isReportLoading, setIsReportLoading] = useState<boolean>(false);
  const [reportError, setReportError] = useState<string | null>(null);

  // Record Marks Upload State
  const [recordAssignmentId, setRecordAssignmentId] = useState<string>('');
  const [recordAssignmentMeta, setRecordAssignmentMeta] = useState<{ execution_weight?: number; viva_weight?: number; journal_weight?: number; max_marks?: number } | null>(null);
  const [journalMaxMarks, setJournalMaxMarks] = useState<number>(15);
  const [recordStudents, setRecordStudents] = useState<RecordMarkStudent[]>([]);
  const [recordEdits, setRecordEdits] = useState<Record<string, { marks: string; remarks: string }>>({});
  const [isRecordLoading, setIsRecordLoading] = useState<boolean>(false);
  const [isRecordSaving, setIsRecordSaving] = useState<boolean>(false);
  const [recordFeedback, setRecordFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [csvBulkText, setCsvBulkText] = useState<string>('');

  // Active Code Inspection Modal
  const [inspectSubmission, setInspectSubmission] = useState<any>(null);

  const loadRecordMarks = async (assignId: string) => {
    if (!assignId) {
      setRecordStudents([]);
      setRecordEdits({});
      setRecordAssignmentMeta(null);
      setJournalMaxMarks(15);
      return;
    }
    setIsRecordLoading(true);
    setRecordFeedback(null);
    try {
      const res = await api.getFacultyRecordMarks(assignId);
      const list = res.students || [];
      const maxJournal = Number(res.journalMaxMarks ?? res.assignment?.journal_weight ?? 15);
      setJournalMaxMarks(maxJournal);
      setRecordAssignmentMeta(res.assignment || null);
      setRecordStudents(list);
      const nextEdits: Record<string, { marks: string; remarks: string }> = {};
      for (const s of list) {
        nextEdits[s.usn] = {
          marks: s.hasUploadedRecord ? String(s.recordMarks) : '',
          remarks: s.remarks || ''
        };
      }
      setRecordEdits(nextEdits);
    } catch (err: any) {
      setRecordFeedback({ type: 'error', text: err.message || 'Failed to load lab journal marks.' });
    } finally {
      setIsRecordLoading(false);
    }
  };

  const loadOverview = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getFacultyPerformanceOverview();
      setOverviewData(data);
      if (data?.assignmentsMonitoring?.length > 0) {
        const firstId = data.assignmentsMonitoring[0].id;
        if (!selectedAssignmentId) setSelectedAssignmentId(firstId);
        if (!recordAssignmentId) {
          setRecordAssignmentId(firstId);
          loadRecordMarks(firstId);
        } else {
          loadRecordMarks(recordAssignmentId);
        }
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load performance analysis overview');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadOverview();
  }, []);

  useEffect(() => {
    if (recordAssignmentId) {
      loadRecordMarks(recordAssignmentId);
    }
  }, [recordAssignmentId]);

  const handleSaveSingleRecordMark = async (usn: string) => {
    if (!recordAssignmentId) return;
    const edit = recordEdits[usn];
    const numMarks = Number(edit?.marks);
    if (!edit || edit.marks.trim() === '' || !Number.isFinite(numMarks) || numMarks < 0 || numMarks > journalMaxMarks) {
      setRecordFeedback({ type: 'error', text: `Enter valid lab journal marks between 0 and ${journalMaxMarks} for ${usn}.` });
      return;
    }

    setIsRecordSaving(true);
    setRecordFeedback(null);
    try {
      const res = await api.saveFacultyRecordMarks({
        assignmentId: recordAssignmentId,
        studentUsn: usn,
        marks: numMarks,
        remarks: edit.remarks || ''
      });
      setRecordFeedback({ type: 'success', text: res.message });
      await loadRecordMarks(recordAssignmentId);
      const data = await api.getFacultyPerformanceOverview();
      setOverviewData(data);
    } catch (err: any) {
      setRecordFeedback({ type: 'error', text: err.message || 'Failed to save lab journal marks.' });
    } finally {
      setIsRecordSaving(false);
    }
  };

  const handleSaveAllRecordMarks = async () => {
    if (!recordAssignmentId) return;
    const entries: Array<{ studentUsn: string; marks: number; remarks?: string }> = [];
    for (const s of recordStudents) {
      const edit = recordEdits[s.usn];
      if (!edit || edit.marks.trim() === '') continue;
      const numMarks = Number(edit.marks);
      if (!Number.isFinite(numMarks) || numMarks < 0 || numMarks > journalMaxMarks) {
        setRecordFeedback({ type: 'error', text: `Invalid lab journal marks for ${s.usn}. Marks must be between 0 and ${journalMaxMarks}.` });
        return;
      }
      entries.push({
        studentUsn: s.usn,
        marks: numMarks,
        remarks: edit.remarks || ''
      });
    }

    if (entries.length === 0) {
      setRecordFeedback({ type: 'error', text: `Enter at least one student mark (0–${journalMaxMarks}) before saving.` });
      return;
    }

    setIsRecordSaving(true);
    setRecordFeedback(null);
    try {
      const res = await api.saveFacultyRecordMarks({
        assignmentId: recordAssignmentId,
        entries
      });
      setRecordFeedback({ type: 'success', text: res.message });
      await loadRecordMarks(recordAssignmentId);
      const data = await api.getFacultyPerformanceOverview();
      setOverviewData(data);
    } catch (err: any) {
      setRecordFeedback({ type: 'error', text: err.message || 'Failed to save lab journal marks.' });
    } finally {
      setIsRecordSaving(false);
    }
  };

  const handleUploadCsvRecords = async () => {
    if (!recordAssignmentId || !csvBulkText.trim()) return;
    const lines = csvBulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);

    const entries: Array<{ studentUsn: string; marks: number; remarks?: string }> = [];
    for (const line of lines) {
      const parts = line.split(',').map((p) => p.trim());
      if (parts.length < 2) continue;
      if (parts[0].toLowerCase() === 'usn') continue; // Skip CSV header
      const usn = parts[0].toUpperCase();
      const marksVal = Number(parts[1]);
      if (!usn || !Number.isFinite(marksVal) || marksVal < 0 || marksVal > journalMaxMarks) continue;
      entries.push({
        studentUsn: usn,
        marks: marksVal,
        remarks: parts.slice(2).join(', ')
      });
    }

    if (entries.length === 0) {
      setRecordFeedback({
        type: 'error',
        text: `No valid CSV rows found. Format each line as: USN,Marks,Optional Remarks (Marks 0–${journalMaxMarks}).`
      });
      return;
    }

    setIsRecordSaving(true);
    setRecordFeedback(null);
    try {
      const res = await api.saveFacultyRecordMarks({
        assignmentId: recordAssignmentId,
        entries
      });
      const skippedText = res.skipped?.length ? ` (Skipped: ${res.skipped.join(', ')})` : '';
      setRecordFeedback({ type: 'success', text: `${res.message}${skippedText}` });
      setCsvBulkText('');
      await loadRecordMarks(recordAssignmentId);
      const data = await api.getFacultyPerformanceOverview();
      setOverviewData(data);
    } catch (err: any) {
      setRecordFeedback({ type: 'error', text: err.message || 'CSV upload failed.' });
    } finally {
      setIsRecordSaving(false);
    }
  };

  const handleDownloadJournalTemplate = () => {
    if (!recordAssignmentId || recordStudents.length === 0) return;
    const selectedLab = assignmentsList.find((a: any) => a.id === recordAssignmentId);
    const label = selectedLab ? `Lab${selectedLab.labNumber}_${selectedLab.title}` : 'Lab_Journal';
    downloadJournalMarksTemplateXlsx(label, journalMaxMarks, recordStudents);
    setRecordFeedback({
      type: 'success',
      text: `Downloaded Excel template for ${recordStudents.length} allocated students. Edit marks in Excel and upload the .xlsx file back here.`
    });
  };

  const handleCsvFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const lower = file.name.toLowerCase();
    if (lower.endsWith('.xlsx') || lower.endsWith('.xls') || lower.endsWith('.ods')) {
      try {
        const rows = await parseExcelFileToRows(file);
        if (rows.length === 0) {
          setRecordFeedback({ type: 'error', text: `No rows found in "${file.name}".` });
          return;
        }
        const headerNormalized = rows[0].map((c) => c.toLowerCase().replace(/[^a-z0-9]+/g, '_'));
        const hasHeader = headerNormalized.some((h) => h === 'usn' || h.includes('usn'));
        const usnCol = hasHeader
          ? Math.max(0, headerNormalized.findIndex((h) => h.includes('usn')))
          : 0;
        const marksCol = hasHeader
          ? headerNormalized.findIndex((h) => h.includes('mark') || h.includes('journal') || h.includes('score'))
          : 1;
        const remarksCol = hasHeader
          ? headerNormalized.findIndex((h) => h.includes('remark') || h.includes('note'))
          : 2;

        const effectiveMarksCol = marksCol >= 0 ? marksCol : 1;
        const startRow = hasHeader ? 1 : 0;
        const formattedLines: string[] = [];

        for (let i = startRow; i < rows.length; i++) {
          const r = rows[i];
          const usn = String(r[usnCol] ?? '').trim().toUpperCase();
          const marks = String(r[effectiveMarksCol] ?? '').trim();
          const remarks = remarksCol >= 0 ? String(r[remarksCol] ?? '').trim() : '';
          if (usn && marks !== '') {
            formattedLines.push(remarks ? `${usn},${marks},${remarks}` : `${usn},${marks}`);
          }
        }

        if (formattedLines.length === 0) {
          setRecordFeedback({
            type: 'error',
            text: `No valid student marks rows found in "${file.name}". Fill marks (0-${journalMaxMarks}) in the Journal Marks column.`
          });
          return;
        }

        setCsvBulkText(formattedLines.join('\n'));
        setRecordFeedback({
          type: 'success',
          text: `Loaded ${formattedLines.length} student rows from ${file.name}. Click "Upload Marks" to save.`
        });
      } catch {
        setRecordFeedback({ type: 'error', text: `Failed to parse Excel file "${file.name}".` });
      }
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCsvBulkText(reader.result);
      }
    };
    reader.readAsText(file);
  };

  const loadStudentReport = async (usn: string) => {
    if (!usn.trim()) return;
    setIsReportLoading(true);
    setReportError(null);
    try {
      const data = await api.getStudentReport(usn.trim().toUpperCase());
      setReportData(data);
      setReportUsn(usn.trim().toUpperCase());
      setActiveSubTab('report');
    } catch (err: any) {
      setReportError(err.message || `Could not find report for USN ${usn}`);
    } finally {
      setIsReportLoading(false);
    }
  };

  const formatSeconds = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    if (m === 0) return `${s}s`;
    return `${m}m ${s}s`;
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center p-16 text-slate-500">
        <div className="w-8 h-8 border-2 border-pink-400 border-t-transparent rounded-full animate-spin mr-3" />
        <span>Loading automatic student performance metrics...</span>
      </div>
    );
  }

  const studentsList = overviewData?.students || [];
  const assignmentsList = overviewData?.assignmentsMonitoring || [];

  const filteredStudents = studentsList.filter((st: any) => {
    const matchesSearch = 
      st.name.toLowerCase().includes(studentSearch.toLowerCase()) ||
      st.usn.toLowerCase().includes(studentSearch.toLowerCase());
    const matchesBranch = selectedBranch === 'all' || st.branch === selectedBranch;
    return matchesSearch && matchesBranch;
  });

  const activeAssignment = assignmentsList.find((a: any) => a.id === selectedAssignmentId) || assignmentsList[0];

  return (
    <div className="space-y-6">
      
      {/* Header & Sub-Tabs Navigation */}
      <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-bold text-black flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-blue-900" />
            Automatic Performance Analysis &amp; Monitoring
          </h2>
          <p className="text-xs text-slate-700 mt-0.5">
            Real-time evaluation tracking, execution penalty deductions, activity duration, and individual USN forensic reports.
          </p>
        </div>

        {/* 4 Sub-Tabs */}
        <div className="bg-[#0b1f3a] p-1.5 rounded-xl border border-blue-900 flex flex-wrap items-center gap-1.5 text-xs font-semibold">
          <button
            onClick={() => setActiveSubTab('students')}
            className={`px-3 py-1.5 rounded-lg border transition cursor-pointer ${
              activeSubTab === 'students'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            A. Student Performance ({studentsList.length})
          </button>

          <button
            onClick={() => setActiveSubTab('assignments')}
            className={`px-3 py-1.5 rounded-lg border transition cursor-pointer ${
              activeSubTab === 'assignments'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            B. Assignment Monitoring ({assignmentsList.length})
          </button>

          <button
            onClick={() => setActiveSubTab('records')}
            className={`px-3 py-1.5 rounded-lg border transition cursor-pointer flex items-center gap-1 ${
              activeSubTab === 'records'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-emerald-300 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload Lab Journal Marks</span>
          </button>

          <button
            onClick={() => setActiveSubTab('report')}
            className={`px-3 py-1.5 rounded-lg border transition cursor-pointer ${
              activeSubTab === 'report'
                ? 'bg-sky-200 text-black border-sky-300 shadow-2xs font-bold'
                : 'border-transparent text-blue-100 hover:text-white hover:bg-blue-900/80'
            }`}
          >
            C. Individual Reports
          </button>

          <button
            onClick={loadOverview}
            className="p-1.5 text-blue-100 hover:text-white hover:bg-blue-900/80 rounded-lg transition cursor-pointer ml-1"
            title="Refresh Data"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SECTION A: STUDENT PERFORMANCE TABLE (Requirement 4A)                     */}
      {/* ========================================================================= */}
      {activeSubTab === 'students' && (
        <div className="space-y-4">
          
          {/* Controls: Search and Branch Filter */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-3.5 rounded-xl text-xs">
            <div className="flex items-center gap-2 flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-500 shrink-0" />
              <input
                type="text"
                placeholder="Search registered student by name or USN..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-slate-900 placeholder-slate-400 focus:outline-none focus:border-pink-400 font-medium"
              />
            </div>

            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Branch:</span>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 focus:outline-none focus:border-pink-400 font-medium cursor-pointer"
              >
                <option value="all">All Branches</option>
                <option value="ISE">ISE</option>
                <option value="CSE">CSE</option>
                <option value="AI & ML">AI & ML</option>
                <option value="AI & DS">AI & DS</option>
              </select>
            </div>
          </div>

          {/* Student Performance Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-700">
                <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                  <tr>
                    <th className="py-3 px-4">Student Name</th>
                    <th className="py-3 px-4">USN</th>
                    <th className="py-3 px-4">Branch & Sem</th>
                    <th className="py-3 px-4">Hands-on Exec (60-70%)</th>
                    <th className="py-3 px-4">Viva / Quiz (15-20%)</th>
                    <th className="py-3 px-4">Lab Journal (10-15%)</th>
                    <th className="py-3 px-4">Allocated Basis</th>
                    <th className="py-3 px-4">Runs / Penalty</th>
                    <th className="py-3 px-4">Active / Idle</th>
                    <th className="py-3 px-4">Final Marks</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredStudents.length === 0 ? (
                    <tr>
                      <td colSpan={11} className="py-12 text-center text-slate-500">
                        {studentsList.length === 0
                          ? 'No registered students yet.'
                          : 'No students matching the filter criteria.'}
                      </td>
                    </tr>
                  ) : (
                    filteredStudents.map((st: any) => {
                      const execWeight = st.executionWeight ?? 65;
                      const vivaWeight = st.vivaWeight ?? 20;
                      const journalWeight = st.journalWeight ?? 15;
                      return (
                      <tr key={st.usn} className="hover:bg-slate-100 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {st.name}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-600">
                          {st.usn}
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {st.branch} • Sem {st.semester}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold">
                          <span className={(st.copyPasteViolations || 0) > 0 ? 'text-rose-600' : 'text-pink-700'}>
                            {st.conductionMarks ?? 0}
                          </span>{' '}
                          <span className="text-[10px] text-slate-500 font-normal">/ {execWeight}%</span>
                          {(() => {
                            const evalsList = Array.isArray(st.evaluations) ? st.evaluations : [];
                            const wrongCount = evalsList.filter((e: any) => e.code_verdict === 'Wrong').length;
                            const correctCount = evalsList.filter((e: any) => e.code_verdict === 'Correct').length;
                            if (wrongCount > 0) {
                              return (
                                <span className="block text-[9px] text-rose-600 font-sans font-bold">
                                  {wrongCount} Wrong Code
                                </span>
                              );
                            }
                            if (correctCount > 0) {
                              return (
                                <span className="block text-[9px] text-emerald-600 font-sans font-semibold">
                                  Code Verified
                                </span>
                              );
                            }
                            return null;
                          })()}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-amber-700">
                          {st.hasAllocatedViva ? (
                            <>
                              {st.quizMarks ?? 0} <span className="text-[10px] text-slate-500 font-normal">/ {vivaWeight}%</span>
                            </>
                          ) : (
                            <span className="text-[11px] text-slate-500 font-normal">Not Alloc.</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-semibold text-emerald-700">
                          {st.recordMarks ?? 0} <span className="text-[10px] text-slate-500 font-normal">/ {journalWeight}%</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-cyan-700">
                          {st.allocatedEarnedMarks ?? 0} <span className="text-slate-500">/ {st.allocatedTotalMarks ?? 0}</span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px]">
                          <span className="text-slate-800">{st.totalExecutions} Runs</span>
                          {(st.copyPasteViolations || 0) > 0 ? (
                            <span className="block text-[10px] text-rose-600 font-bold">
                              Copy/Paste (-{execWeight})
                            </span>
                          ) : st.executionPenaltyMarksDeducted > 0 ? (
                            <span className="block text-[10px] text-rose-600 font-bold">
                              -{st.executionPenaltyMarksDeducted} (&gt;7 runs)
                            </span>
                          ) : (
                            <span className="block text-[10px] text-emerald-600">0 penalty</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px]">
                          <span className="text-emerald-600 font-bold">{formatSeconds(st.activeSeconds)}</span>
                          <span className="text-slate-500"> / {formatSeconds(st.idleSeconds)}</span>
                        </td>
                        <td className="py-3 px-4 font-mono font-bold">
                          <span className="text-base text-pink-700">
                            {st.finalCalculatedMarks}
                          </span>
                          <span className="text-[10px] text-slate-500 font-normal"> / 100</span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            onClick={() => loadStudentReport(st.usn)}
                            className="px-2.5 py-1 rounded-lg bg-pink-100 hover:bg-pink-200 text-pink-800 border border-pink-200 text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 ml-auto"
                          >
                            <span>Report</span>
                            <ArrowRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION B: ASSIGNMENT MONITORING (Requirement 4B)                          */}
      {/* ========================================================================= */}
      {activeSubTab === 'assignments' && (
        <div className="space-y-4">
          
          {/* Assignment Selector Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 p-4 rounded-xl text-xs">
            <div className="flex items-center gap-3">
              <span className="font-semibold text-slate-700 flex items-center gap-1.5">
                <FileCode2 className="w-4 h-4 text-pink-500" />
                Select Laboratory Program:
              </span>
              <select
                value={selectedAssignmentId}
                onChange={(e) => setSelectedAssignmentId(e.target.value)}
                className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-1.5 text-slate-900 font-medium focus:outline-none focus:border-pink-400 cursor-pointer"
              >
                {assignmentsList.length === 0 ? (
                  <option value="">No laboratory programs assigned yet</option>
                ) : (
                  assignmentsList.map((a: any) => (
                    <option key={a.id} value={a.id}>
                      Lab {a.labNumber}: {a.title} ({a.allocatedCount} Allocated)
                    </option>
                  ))
                )}
              </select>
            </div>

            {activeAssignment && (
              <div className="flex items-center gap-4 text-xs font-mono">
                <div className="flex items-center gap-1.5 text-slate-500">
                  <span>Allocated:</span>
                  <strong className="text-slate-900">{activeAssignment.allocatedCount}</strong>
                </div>
                <div className="flex items-center gap-1.5 text-emerald-600">
                  <span>Submitted:</span>
                  <strong className="text-emerald-700">{activeAssignment.submittedCount}</strong>
                </div>
                <div className="flex items-center gap-1.5 text-amber-600">
                  <span>Pending:</span>
                  <strong className="text-amber-700">{activeAssignment.pendingCount}</strong>
                </div>
              </div>
            )}
          </div>

          {/* Student Allocations and Submissions Table for this Lab */}
          {!activeAssignment ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-slate-500 text-xs space-y-2">
              <FileCode2 className="w-8 h-8 mx-auto text-slate-500" />
              <p className="text-slate-700 font-semibold">No laboratory programs assigned yet.</p>
              <p>Create and publish a lab program in Assign Lab Program to monitor allocations and execution metrics.</p>
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
              <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Lab {activeAssignment.labNumber}: {activeAssignment.title}
                  </h3>
                  <span className="text-[11px] text-slate-500">
                    {activeAssignment.subject} • Due: {activeAssignment.dueDate} • Max Marks: {activeAssignment.maxMarks} • Split: {activeAssignment.executionWeight ?? 65}% / {activeAssignment.vivaWeight ?? 20}% / {activeAssignment.journalWeight ?? 15}%
                  </span>
                </div>
                <span className="text-xs text-slate-500 font-mono">
                  {activeAssignment.studentDetails?.length || 0} Enrolled Students
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">USN</th>
                      <th className="py-3 px-4">Submission Status</th>
                      <th className="py-3 px-4">Code Executions</th>
                      <th className="py-3 px-4">Penalty</th>
                      <th className="py-3 px-4">Auto Final Score</th>
                      <th className="py-3 px-4">Program Output</th>
                      <th className="py-3 px-4 text-right">Inspect</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {!activeAssignment.studentDetails || activeAssignment.studentDetails.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-500">
                          No students allocated to this laboratory program yet.
                        </td>
                      </tr>
                    ) : activeAssignment.studentDetails.map((st: any) => (
                      <tr key={st.student_usn} className="hover:bg-slate-100 transition">
                        <td className="py-3 px-4 font-semibold text-slate-900">
                          {st.student_name}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold text-blue-600">
                          {st.student_usn}
                        </td>
                        <td className="py-3 px-4 space-y-1">
                          <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                            st.submission_status === 'Submitted' || st.submission_status === 'Evaluated'
                              ? 'bg-emerald-100 text-emerald-700 border border-emerald-200'
                              : st.total_executions > 0
                              ? 'bg-blue-100 text-blue-700 border border-blue-200'
                              : 'bg-amber-100 text-amber-700 border border-amber-200'
                          }`}>
                            {st.submission_status || (st.total_executions > 0 ? 'In Progress' : 'Pending')}
                          </span>
                          {(() => {
                            const verdict = st.code_verdict || st.submission_verdict;
                            const reason = st.code_validation_reason || st.submission_validation_reason || '';
                            if (!verdict || verdict === 'Pending') return null;
                            return (
                              <span
                                title={reason}
                                className={`block w-fit px-1.5 py-0.2 rounded text-[9px] font-bold uppercase tracking-wider ${
                                  verdict === 'Correct'
                                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    : verdict === 'Partial'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-300'
                                }`}
                              >
                                {verdict === 'Wrong' ? 'Wrong Code (0)' : verdict}
                              </span>
                            );
                          })()}
                        </td>
                        <td className="py-3 px-4 font-mono">
                          <span className="font-semibold text-slate-900">{st.total_executions || 0} Runs</span>
                          {(st.total_executions || 0) <= 7 ? (
                            <span className="text-[10px] text-emerald-600 block">7 Free</span>
                          ) : (
                            <span className="text-[10px] text-rose-600 block">Over 7 limit</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold">
                          {(st.copy_paste_penalty || 0) > 0 ? (
                            <span className="text-rose-700 bg-rose-50 px-2 py-0.5 rounded border border-rose-200 text-[10px]">
                              -{st.execution_weight ?? activeAssignment.executionWeight ?? 65} (Copy/Paste)
                            </span>
                          ) : (st.execution_penalty || 0) > 0 ? (
                            <span className="text-rose-600">-{st.execution_penalty} Marks</span>
                          ) : (
                            <span className="text-emerald-600">0</span>
                          )}
                        </td>
                        <td className="py-3 px-4 font-mono font-bold">
                          <span className="text-pink-700 text-sm">
                            {st.final_score !== null && st.final_score !== undefined ? st.final_score : '—'}
                          </span>
                          <span className="text-[10px] text-slate-500 font-normal"> / 100</span>
                        </td>
                        <td className="py-3 px-4 max-w-xs truncate text-[11px] font-mono text-slate-500">
                          {st.execution_result || '—'}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {st.code && (
                              <button
                                onClick={() => setInspectSubmission(st)}
                                className="p-1.5 rounded-lg bg-blue-100 hover:bg-blue-100 text-blue-700 border border-blue-200 text-[11px] transition cursor-pointer"
                                title="View Submitted Code"
                              >
                                <Terminal className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              onClick={() => loadStudentReport(st.student_usn)}
                              className="p-1.5 rounded-lg bg-pink-100 hover:bg-pink-200 text-pink-800 border border-pink-200 text-[11px] transition cursor-pointer"
                              title="View Individual Report"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

        </div>
      )}

      {/* ========================================================================= */}
      {/* SECTION D: FACULTY LAB JOURNAL MARKS UPLOAD (10 - 15% WEIGHT)             */}
      {/* ========================================================================= */}
      {activeSubTab === 'records' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-5 shadow-xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-emerald-600" />
                  Upload Lab Journal Marks (Out of {journalMaxMarks})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Award or bulk-upload 0–{journalMaxMarks} Lab Journal marks per student. Updates the weighted score (Hands-on Exec {recordAssignmentMeta?.execution_weight ?? 65}% + Viva/Quiz {recordAssignmentMeta?.viva_weight ?? 20}% + Lab Journal {journalMaxMarks}%) immediately.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500 font-medium">Lab Program:</span>
                <select
                  value={recordAssignmentId}
                  onChange={(e) => setRecordAssignmentId(e.target.value)}
                  className="bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 font-medium focus:outline-none focus:border-emerald-500 cursor-pointer"
                >
                  {assignmentsList.length === 0 ? (
                    <option value="">No lab programs assigned yet</option>
                  ) : (
                    assignmentsList.map((a: any) => (
                      <option key={a.id} value={a.id}>
                        Lab {a.labNumber}: {a.title} ({a.allocatedCount} Students)
                      </option>
                    ))
                  )}
                </select>

                <button
                  onClick={handleSaveAllRecordMarks}
                  disabled={isRecordSaving || recordStudents.length === 0}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold shadow-md shadow-emerald-600/25 transition cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isRecordSaving ? 'Saving...' : 'Save All Journal Marks'}</span>
                </button>
              </div>
            </div>

            {recordFeedback && (
              <div className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                recordFeedback.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                  : 'bg-rose-50 text-rose-700 border border-rose-200'
              }`}>
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{recordFeedback.text}</span>
              </div>
            )}

            {/* Quick Excel / CSV Bulk Upload Section */}
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
                    Bulk Excel / CSV Upload (USN, Marks out of {journalMaxMarks}, Remarks)
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Download the Excel template (.xlsx), fill marks in Excel/Sheets, and upload it back, or paste lines directly (e.g., <code className="text-slate-700 font-mono">1MS24IS001,{Math.max(1, journalMaxMarks - 2)},Neat lab journal</code>).
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadJournalTemplate}
                    disabled={!recordAssignmentId || recordStudents.length === 0}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-100 disabled:opacity-40 text-emerald-700 text-xs font-semibold cursor-pointer border border-emerald-300 transition"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Excel Template (.xlsx)</span>
                  </button>
                  <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer border border-slate-300 transition">
                    <Upload className="w-3.5 h-3.5" />
                    <span>Choose Excel / CSV File</span>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv"
                      onChange={handleCsvFileSelect}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2">
                <textarea
                  rows={2}
                  value={csvBulkText}
                  onChange={(e) => setCsvBulkText(e.target.value)}
                  placeholder={`1MS24IS001, ${Math.max(1, journalMaxMarks - 2)}, Complete lab journal\n1MS24IS002, ${journalMaxMarks}, Excellent`}
                  className="flex-1 bg-white border border-slate-300 rounded-xl p-2.5 text-xs font-mono text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleUploadCsvRecords}
                  disabled={isRecordSaving || !csvBulkText.trim() || !recordAssignmentId}
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white text-xs font-bold transition cursor-pointer shrink-0 self-end sm:self-stretch"
                >
                  Upload Marks
                </button>
              </div>
            </div>
          </div>

          {/* Per-Student Inline Lab Journal Marks Table */}
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
            {isRecordLoading ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                Loading allocated students and lab journal marks...
              </div>
            ) : !recordAssignmentId || recordStudents.length === 0 ? (
              <div className="p-12 text-center text-slate-500 text-xs">
                No students allocated to this laboratory program yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                    <tr>
                      <th className="py-3 px-4">USN</th>
                      <th className="py-3 px-4">Student Name</th>
                      <th className="py-3 px-4">Hands-on Exec ({recordAssignmentMeta?.execution_weight ?? 65}%)</th>
                      <th className="py-3 px-4">Viva / Quiz ({recordAssignmentMeta?.viva_weight ?? 20}%)</th>
                      <th className="py-3 px-4">Lab Journal (0–{journalMaxMarks}) *</th>
                      <th className="py-3 px-4">Remarks</th>
                      <th className="py-3 px-4">Final (/100)</th>
                      <th className="py-3 px-4 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {recordStudents.map((st) => {
                      const edit = recordEdits[st.usn] || { marks: '', remarks: '' };
                      const execWeight = st.executionWeight ?? recordAssignmentMeta?.execution_weight ?? 65;
                      return (
                        <tr key={st.usn} className="hover:bg-slate-100 transition">
                          <td className="py-3 px-4 font-mono font-bold text-blue-600">{st.usn}</td>
                          <td className="py-3 px-4 font-semibold text-slate-900">
                            {st.name}
                            <span className="block text-[10px] text-slate-500 font-normal">
                              {st.branch} Sem {st.semester} • Batch {st.batch}
                            </span>
                          </td>
                          <td className="py-3 px-4 font-mono" title={st.codeValidationReason || ''}>
                            <span className={st.copyPastePenalty > 0 ? 'text-rose-600 font-bold' : 'text-pink-700 font-semibold'}>
                              {st.conductionMarks}
                            </span>
                            <span className="text-[10px] text-slate-500"> / {execWeight}%</span>
                            {st.copyPastePenalty > 0 && (
                              <span className="block text-[9px] text-rose-600">Copy/Paste -{execWeight}</span>
                            )}
                            {st.codeVerdict && st.codeVerdict !== 'Pending' && (
                              <span className={`block text-[9px] font-sans font-bold ${
                                st.codeVerdict === 'Correct'
                                  ? 'text-emerald-600'
                                  : st.codeVerdict === 'Partial'
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                              }`}>
                                {st.codeVerdict === 'Wrong' ? 'Wrong Code' : st.codeVerdict}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 font-mono text-amber-700 font-semibold">
                            {st.hasAllocatedViva ? `${st.quizMarks} / ${st.vivaWeight ?? 20}%` : <span className="text-slate-500 font-normal">Not Alloc.</span>}
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="number"
                              min={0}
                              max={journalMaxMarks}
                              step={0.5}
                              placeholder={`0–${journalMaxMarks}`}
                              value={edit.marks}
                              onChange={(e) =>
                                setRecordEdits((prev) => ({
                                  ...prev,
                                  [st.usn]: { ...edit, marks: e.target.value }
                                }))
                              }
                              className="w-24 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 font-mono font-bold text-xs focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-3 px-4">
                            <input
                              type="text"
                              placeholder="Optional remark..."
                              value={edit.remarks}
                              onChange={(e) =>
                                setRecordEdits((prev) => ({
                                  ...prev,
                                  [st.usn]: { ...edit, remarks: e.target.value }
                                }))
                              }
                              className="w-40 bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-900 text-xs focus:outline-none focus:border-emerald-500"
                            />
                          </td>
                          <td className="py-3 px-4 font-mono font-bold text-pink-700 text-sm">
                            {st.finalScore}
                            {st.allocatedTotalMarks !== undefined && (
                              <span className="block text-[10px] text-cyan-700 font-normal">
                                {st.allocatedEarnedMarks ?? 0}/{st.allocatedTotalMarks} alloc
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => handleSaveSingleRecordMark(st.usn)}
                              disabled={isRecordSaving}
                              className="px-3 py-1.5 rounded-lg bg-emerald-100 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-semibold transition cursor-pointer"
                            >
                              Save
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

      {/* ========================================================================= */}
      {/* SECTION C: INDIVIDUAL STUDENT REPORT BY USN (Requirement 4C)              */}
      {/* ========================================================================= */}
      {activeSubTab === 'report' && (
        <div className="space-y-6">
          
          {/* USN Search Bar */}
          <div className="bg-white border border-slate-200 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3 flex-1 max-w-lg">
              <span className="text-xs font-semibold text-slate-700 shrink-0">Search Student USN:</span>
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="Enter registered student USN..."
                  value={reportUsn}
                  onChange={(e) => setReportUsn(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && loadStudentReport(reportUsn)}
                  className="w-full bg-slate-50 border border-slate-300 rounded-xl px-3 py-2 text-xs text-slate-900 uppercase font-mono focus:outline-none focus:border-pink-400"
                />
              </div>
              <button
                onClick={() => loadStudentReport(reportUsn)}
                disabled={isReportLoading}
                className="px-4 py-2 rounded-xl bg-pink-100 hover:bg-pink-200 text-pink-900 border border-pink-300 font-bold text-xs shadow-sm shadow-pink-200/50 transition cursor-pointer"
              >
                {isReportLoading ? 'Searching...' : 'Search'}
              </button>
            </div>

            {/* Quick Select Buttons for Registered Students */}
            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500 text-[11px]">Quick Load:</span>
              {studentsList.length === 0 ? (
                <span className="text-slate-500 italic text-[11px]">No registered students yet</span>
              ) : (
                studentsList.slice(0, 4).map((st: any) => (
                  <button
                    key={st.usn}
                    onClick={() => loadStudentReport(st.usn)}
                    className="px-2 py-1 rounded bg-slate-100 hover:bg-pink-50 text-pink-700 font-mono text-[11px] cursor-pointer"
                  >
                    {st.usn}
                  </button>
                ))
              )}
            </div>
          </div>

          {reportError && (
            <div className="p-4 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
              <span>{reportError}</span>
            </div>
          )}

          {!reportData && !reportError && !isReportLoading && (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500 space-y-2">
              <User className="w-8 h-8 mx-auto text-slate-500" />
              <p className="text-slate-700 font-semibold">Search for a student by USN</p>
              <p>Enter a registered student&apos;s USN above to view their weighted performance breakdown, paste audit log, and execution history.</p>
            </div>
          )}

          {/* Student Report Content */}
          {reportData && !isReportLoading && (
            <div className="space-y-6">
              
              {/* Student Profile & Overall Performance Banner */}
              <div className="bg-gradient-to-r from-white via-slate-50 to-slate-100 border border-slate-200 rounded-2xl p-6 shadow-xl">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div>
                    <div className="flex items-center gap-3">
                      <h3 className="text-lg font-bold text-slate-900">{reportData.student.name}</h3>
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold bg-blue-100 text-blue-700 border border-blue-200">
                        {reportData.student.usn}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-pink-100 text-pink-800 border border-pink-200">
                        {reportData.student.branch} • Semester {reportData.student.semester}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-1 font-mono">
                      Email: {reportData.student.email} • Enrolled: {new Date(reportData.student.created_at).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="bg-pink-50 border border-pink-200 rounded-xl p-3 text-center min-w-[140px]">
                    <span className="text-[10px] uppercase font-bold text-pink-700 tracking-wider block">Overall Performance</span>
                    <span className="text-3xl font-extrabold text-slate-900 font-mono">
                      {reportData.overall.overallScore} <span className="text-sm font-normal text-slate-500">/ 100</span>
                    </span>
                  </div>
                </div>

                {/* 5 Overall Stat Cards */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mt-4 text-xs font-mono">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 text-[10px] block">Assignments Allocated</span>
                    <strong className="text-slate-900 text-base">{reportData.overall.totalAssignments}</strong>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 text-[10px] block">Completed Submissions</span>
                    <strong className="text-emerald-600 text-base">{reportData.overall.completedAssignments}</strong>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 text-[10px] block">Total Executions</span>
                    <strong className="text-blue-600 text-base">{reportData.overall.totalExecutions} Runs</strong>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 text-[10px] block">Total Penalties Deducted</span>
                    <strong className={reportData.overall.totalPenaltyDeducted > 0 ? "text-rose-600 text-base" : "text-emerald-600 text-base"}>
                      -{reportData.overall.totalPenaltyDeducted} Marks
                    </strong>
                  </div>
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                    <span className="text-slate-500 text-[10px] block">Active / Idle Time</span>
                    <span className="text-emerald-600 font-bold">{formatSeconds(reportData.overall.totalActiveSeconds)}</span>
                    <span className="text-slate-500"> / {formatSeconds(reportData.overall.totalIdleSeconds)}</span>
                  </div>
                </div>
              </div>

              {/* Detailed Assignment-Wise Marks Breakdown Table */}
              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-pink-500" />
                    Weighted Lab &amp; Viva Detailed Assignment Breakdown
                  </h4>
                  <span className="text-xs text-slate-500 font-mono">
                    {reportData.assignmentEvaluations?.length || 0} Records
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-700">
                    <thead className="bg-slate-50 text-[10px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-3">Lab #</th>
                        <th className="py-3 px-3">Assignment Title</th>
                        <th className="py-3 px-3">Hands-on Exec</th>
                        <th className="py-3 px-3">Viva / Quiz</th>
                        <th className="py-3 px-3">Lab Journal</th>
                        <th className="py-3 px-3">Allocated Basis</th>
                        <th className="py-3 px-3">Executions</th>
                        <th className="py-3 px-3">Deductions</th>
                        <th className="py-3 px-3">Final (/100)</th>
                        <th className="py-3 px-3">Faculty Feedback</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 font-mono text-[11px]">
                      {reportData.assignmentEvaluations?.map((ev: any) => {
                        const execWeight = ev.execution_weight ?? 65;
                        const vivaWeight = ev.viva_weight ?? 20;
                        const journalWeight = ev.journal_weight ?? 15;
                        return (
                        <tr key={ev.id} className="hover:bg-slate-100 transition">
                          <td className="py-3 px-3 font-bold text-blue-600">
                            Lab {ev.lab_number}
                          </td>
                          <td className="py-3 px-3 font-sans font-semibold text-slate-900 max-w-xs truncate">
                            {ev.title}
                          </td>
                          <td className="py-3 px-3 text-pink-700" title={ev.code_validation_reason || ''}>
                            {ev.conduction_marks ?? 0} <span className="text-[10px] text-slate-500">/ {execWeight}%</span>
                            {ev.code_verdict && ev.code_verdict !== 'Pending' && (
                              <span className={`block text-[9px] font-sans font-bold ${
                                ev.code_verdict === 'Correct'
                                  ? 'text-emerald-600'
                                  : ev.code_verdict === 'Partial'
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                              }`}>
                                {ev.code_verdict === 'Wrong' ? 'Wrong Code' : ev.code_verdict}
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-amber-700">
                            {ev.has_allocated_viva ? (
                              <>
                                {ev.quiz_marks ?? 0} <span className="text-[10px] text-slate-500">/ {vivaWeight}%</span>
                              </>
                            ) : (
                              <span className="text-slate-500">Not Alloc.</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-emerald-700">
                            {ev.record_marks ?? 0} <span className="text-[10px] text-slate-500">/ {journalWeight}%</span>
                          </td>
                          <td className="py-3 px-3 text-cyan-700">
                            {ev.allocated_earned_marks ?? 0} / {ev.allocated_total_marks ?? ev.max_marks ?? 20}
                          </td>
                          <td className="py-3 px-3 text-slate-800">{ev.execution_count} Runs</td>
                          <td className="py-3 px-3 text-rose-600 font-bold">
                            {(ev.copy_paste_penalty || 0) > 0
                              ? `-${execWeight} (Copy/Paste)`
                              : ev.execution_penalty > 0
                              ? `-${ev.execution_penalty} (>7 runs)`
                              : '0'}
                          </td>
                          <td className="py-3 px-3 text-base font-bold text-pink-700">
                            {ev.final_score}
                          </td>
                          <td className="py-3 px-3 font-sans text-slate-700 italic max-w-xs truncate">
                            {ev.faculty_feedback || '—'}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Two Column Grid: Copy-Paste Events Log & Code Execution Logs */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                
                {/* Copy-Paste Log */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-2">
                    <Copy className="w-4 h-4 text-amber-600" />
                    Copy-Paste Events Audit Log ({reportData.pasteLogs?.length || 0})
                  </h4>

                  {reportData.pasteLogs?.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No paste events recorded. Student wrote code manually.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {reportData.pasteLogs?.map((p: any) => (
                        <div key={p.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono">
                            <span>{new Date(p.timestamp).toLocaleTimeString()} • {p.assignment_title || 'Workspace'}</span>
                            <span className="font-bold text-amber-600">{p.character_count} chars</span>
                          </div>
                          <div className="bg-white p-2 rounded text-[11px] font-mono text-slate-700 truncate">
                            "{p.pasted_snippet}"
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Recent Code Execution Logs */}
                <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3">
                  <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2 border-b border-slate-200 pb-2">
                    <Terminal className="w-4 h-4 text-blue-600" />
                    Code Execution History ({reportData.executionLogs?.length || 0})
                  </h4>

                  {reportData.executionLogs?.length === 0 ? (
                    <div className="p-6 text-center text-xs text-slate-500">
                      No execution logs available.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                      {reportData.executionLogs?.map((e: any) => (
                        <div key={e.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-slate-500">{new Date(e.created_at).toLocaleTimeString()} • {e.language}</span>
                            <span className={`px-1.5 py-0.2 rounded font-bold uppercase text-[9px] ${
                              e.status === 'success' ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'
                            }`}>
                              {e.status}
                            </span>
                          </div>
                          <div className="text-[11px] font-mono text-slate-700 truncate">
                            Output: {e.output || e.error || 'Empty output'}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

              </div>

            </div>
          )}

        </div>
      )}

      {/* Code Inspection Modal */}
      {inspectSubmission && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <div>
                <h4 className="text-xs font-bold text-slate-900">
                  Submission Code: {inspectSubmission.student_name} ({inspectSubmission.student_usn})
                </h4>
                <span className="text-[11px] text-slate-500 font-mono">Language: {inspectSubmission.language}</span>
              </div>
              <button
                onClick={() => setInspectSubmission(null)}
                className="text-slate-500 hover:text-slate-900 px-2 py-1 rounded bg-slate-100 text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
            <div className="p-4 overflow-y-auto flex-1 bg-slate-50 font-mono text-xs text-slate-800 whitespace-pre">
              {inspectSubmission.code}
            </div>
            {(inspectSubmission.code_verdict || inspectSubmission.submission_verdict) && (inspectSubmission.code_verdict || inspectSubmission.submission_verdict) !== 'Pending' && (
              <div className={`px-4 py-2.5 border-t border-slate-200 text-xs ${
                (inspectSubmission.code_verdict || inspectSubmission.submission_verdict) === 'Correct'
                  ? 'bg-emerald-50 text-emerald-700'
                  : (inspectSubmission.code_verdict || inspectSubmission.submission_verdict) === 'Partial'
                  ? 'bg-amber-50 text-amber-700'
                  : 'bg-rose-50 text-rose-700'
              }`}>
                <strong className="uppercase tracking-wider mr-2">
                  Auto Check: {inspectSubmission.code_verdict || inspectSubmission.submission_verdict}
                </strong>
                <span>{inspectSubmission.code_validation_reason || inspectSubmission.submission_validation_reason || ''}</span>
              </div>
            )}
            {inspectSubmission.execution_result && (
              <div className="p-3 border-t border-slate-200 bg-white text-xs font-mono text-slate-700">
                <span className="text-slate-500 block text-[10px]">Execution Result:</span>
                {inspectSubmission.execution_result}
              </div>
            )}
          </div>
        </div>
      )}

    </div>
  );
};
