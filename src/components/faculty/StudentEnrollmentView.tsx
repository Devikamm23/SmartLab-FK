import React, { useState, useEffect } from 'react';
import { ALL_BRANCHES, ALL_SEMESTERS, ALL_BATCHES, Branch } from '../../types.ts';
import { api } from '../../services/api.ts';
import { 
  Users, 
  Search, 
  Filter, 
  User as UserIcon, 
  X,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';

export const StudentEnrollmentView: React.FC = () => {
  const [students, setStudents] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [selectedSemester, setSelectedSemester] = useState<string>('all');
  const [selectedBatch, setSelectedBatch] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Selected student for Profile modal
  const [profileModalStudent, setProfileModalStudent] = useState<any | null>(null);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [actionErrorMsg, setActionErrorMsg] = useState<string | null>(null);

  const loadStudents = async () => {
    setIsLoading(true);
    try {
      const res = await api.getStudents({
        branch: selectedBranch !== 'all' ? selectedBranch : undefined,
        semester: selectedSemester !== 'all' ? selectedSemester : undefined,
        batch: selectedBatch !== 'all' ? selectedBatch : undefined,
        search: searchQuery || undefined
      });
      setStudents(res.students || []);
    } catch (err) {
      console.error('Failed to load students:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, [selectedBranch, selectedSemester, selectedBatch]);

  const handleBatchUpdate = async (usn: string, newBatch: string) => {
    try {
      await api.updateStudentBatch(usn, newBatch);
      setStudents((prev) => prev.map((s) => (s.usn === usn ? { ...s, batch: newBatch } : s)));
      setActionSuccessMsg(`Updated batch for ${usn} to ${newBatch}.`);
      setTimeout(() => setActionSuccessMsg(null), 3000);
    } catch (err: any) {
      setActionErrorMsg(err.message || 'Failed to update student batch');
      setTimeout(() => setActionErrorMsg(null), 4000);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadStudents();
  };

  return (
    <div className="space-y-6">
      
      {/* Header */}
      <div>
        <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
          <Users className="w-5 h-5 text-blue-600" />
          Student Enrollment Directory
        </h2>
        <p className="text-xs text-slate-500">
          Search, filter, update lab batches, and inspect enrollment profiles for registered students.
        </p>
      </div>

      {actionSuccessMsg && (
        <div className="flex items-center gap-2 p-3 bg-emerald-50 border border-emerald-200 rounded-xl text-xs text-emerald-700">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {actionErrorMsg && (
        <div className="flex items-center gap-2 p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{actionErrorMsg}</span>
        </div>
      )}

      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 p-4 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-lg">
        
        {/* Search */}
        <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1 max-w-md">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by student name or USN..."
              className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500"
            />
          </div>
          <button
            type="submit"
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold cursor-pointer"
          >
            Search
          </button>
        </form>

        {/* Filters */}
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <Filter className="w-3.5 h-3.5 text-blue-600" />
            <span>Branch:</span>
            <select
              value={selectedBranch}
              onChange={(e) => setSelectedBranch(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Branches</option>
              {ALL_BRANCHES.map(b => (
                <option key={b.id} value={b.id}>{b.id}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Semester:</span>
            <select
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Semesters</option>
              {ALL_SEMESTERS.map(s => (
                <option key={s} value={s}>Sem {s}</option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5 text-xs text-slate-500">
            <span>Batch:</span>
            <select
              value={selectedBatch}
              onChange={(e) => setSelectedBatch(e.target.value)}
              className="bg-slate-50 border border-slate-200 rounded-lg px-2 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-blue-500"
            >
              <option value="all">All Batches</option>
              {ALL_BATCHES.map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>
        </div>

      </div>

      {/* Directory Table */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
            Enrolled Students ({students.length})
          </span>
        </div>

        {isLoading ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            Loading student directory...
          </div>
        ) : students.length === 0 ? (
          <div className="p-12 text-center text-slate-500 text-xs">
            {searchQuery || selectedBranch !== 'all' || selectedSemester !== 'all' || selectedBatch !== 'all'
              ? 'No students found matching the selected filter criteria.'
              : 'No registered students yet. Students will appear here after they register.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500 font-mono border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4">Student Name</th>
                  <th className="py-3 px-4">USN</th>
                  <th className="py-3 px-4">Branch & Semester</th>
                  <th className="py-3 px-4">Batch</th>
                  <th className="py-3 px-4">Email Address</th>
                  <th className="py-3 px-4">Total Runs</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {students.map((st) => (
                  <tr key={st.usn} className="hover:bg-slate-100 transition">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {st.name}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-bold text-blue-600">
                      {st.usn}
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="font-medium text-slate-700">
                        {st.branch} • Sem {st.semester}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={st.batch || 'A'}
                        onChange={(e) => handleBatchUpdate(st.usn, e.target.value)}
                        className="bg-slate-50 border border-slate-300 rounded-lg px-2 py-1 text-[11px] font-mono text-pink-700 focus:outline-none focus:border-pink-400 cursor-pointer"
                      >
                        {Array.from(new Set([st.batch || 'A', ...ALL_BATCHES])).map((b) => (
                          <option key={b} value={b}>Batch {b}</option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 font-mono text-[11px]">
                      {st.email}
                    </td>
                    <td className="py-3.5 px-4 font-mono font-semibold text-blue-700">
                      {st.total_compilations}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => setProfileModalStudent(st)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition cursor-pointer"
                        >
                          View Profile
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Student Profile Modal */}
      {profileModalStudent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-md">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <UserIcon className="w-5 h-5 text-blue-600" />
                <span>Student Academic Record</span>
              </h3>
              <button
                onClick={() => setProfileModalStudent(null)}
                className="text-slate-500 hover:text-slate-900 p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-600 border border-blue-200 font-bold font-mono text-xl flex items-center justify-center">
                  {profileModalStudent.name.charAt(0)}
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900">{profileModalStudent.name}</h4>
                  <p className="text-slate-500 font-mono">USN: {profileModalStudent.usn}</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Branch:</span>
                  <span className="font-semibold text-slate-900">{profileModalStudent.branch}</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Semester:</span>
                  <span className="font-semibold text-slate-900">Semester {profileModalStudent.semester}</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Official Email:</span>
                  <span className="font-mono text-slate-900 text-[11px] truncate block">{profileModalStudent.email}</span>
                </div>

                <div className="bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <span className="text-slate-500 block text-[11px]">Total Compilations:</span>
                  <span className="font-bold text-blue-600 font-mono">{profileModalStudent.total_compilations} Runs</span>
                </div>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 flex items-center justify-between">
                <div>
                  <span className="text-slate-500 block text-[11px]">Account Status:</span>
                  <span className="font-bold text-emerald-600">
                    Active Academic Account
                  </span>
                </div>
                <span className="font-mono text-[11px] text-pink-700">
                  Batch {profileModalStudent.batch || 'A'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
};
