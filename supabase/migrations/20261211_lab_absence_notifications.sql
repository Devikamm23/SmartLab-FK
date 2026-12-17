-- Supabase / PostgreSQL Migration & Row Level Security (RLS)
-- Tables: lab_absence_requests, notifications (aligned with SmartLab TEXT IDs)

CREATE TABLE IF NOT EXISTS public.lab_absence_requests (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  department TEXT NOT NULL,
  branch TEXT NOT NULL,
  semester INTEGER NOT NULL,
  batch TEXT NOT NULL,
  subject_id TEXT,
  subject_name TEXT NOT NULL,
  lab_session_date TEXT NOT NULL,
  lab_start_time TEXT NOT NULL,
  lab_end_time TEXT NOT NULL,
  reason TEXT NOT NULL,
  supporting_document_url TEXT,
  supporting_document_name TEXT,
  status TEXT NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  faculty_id TEXT,
  faculty_name TEXT,
  faculty_comment TEXT,
  decided_by_faculty_id TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_absence_student_id
  ON public.lab_absence_requests (student_id);

CREATE INDEX IF NOT EXISTS idx_absence_status
  ON public.lab_absence_requests (status);

CREATE INDEX IF NOT EXISTS idx_absence_branch_sem
  ON public.lab_absence_requests (branch, semester, batch);

CREATE TABLE IF NOT EXISTS public.notifications (
  id TEXT PRIMARY KEY,
  recipient_id TEXT NOT NULL,
  recipient_role TEXT NOT NULL,
  request_id TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_recipient
  ON public.notifications (recipient_id, is_read, created_at DESC);

ALTER TABLE public.lab_absence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
