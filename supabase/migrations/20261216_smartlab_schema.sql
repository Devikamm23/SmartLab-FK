-- SmartLab Complete Supabase (PostgreSQL) Schema Migration
-- Run this script once in your Supabase Dashboard -> SQL Editor.
-- All tables use Row Level Security (RLS) so sensitive records (like password hashes)
-- remain private on the server and are accessed only through the Express backend
-- using SUPABASE_SECRET_KEY.

-- 1. Core Users Table (Stores Student & Faculty Registrations)
CREATE TABLE IF NOT EXISTS public.users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('student', 'faculty', 'admin')),
  name TEXT NOT NULL,
  username TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  email TEXT NOT NULL,
  branch TEXT,
  semester INTEGER,
  batch TEXT,
  faculty_id TEXT UNIQUE,
  usn TEXT UNIQUE,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL
);

-- Ensure optional registration columns exist if users table was created earlier
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS branch TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS semester INTEGER;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS batch TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS faculty_id TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS usn TEXT;
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- Safe read-only views (without password_hash/salt) for inspecting registered students & faculty
CREATE OR REPLACE VIEW public.student_registrations
WITH (security_invoker = true) AS
SELECT
  id,
  name AS full_name,
  usn,
  email,
  branch,
  semester,
  batch,
  status,
  created_at
FROM public.users
WHERE role = 'student';

CREATE OR REPLACE VIEW public.faculty_registrations
WITH (security_invoker = true) AS
SELECT
  id,
  name AS full_name,
  faculty_id,
  email,
  branch AS department,
  status,
  created_at
FROM public.users
WHERE role IN ('faculty', 'admin');

-- 2. Authentication, Biometrics & Sessions
CREATE TABLE IF NOT EXISTS public.passkeys (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_identifier TEXT NOT NULL,
  role TEXT NOT NULL,
  public_key TEXT NOT NULL,
  counter INTEGER NOT NULL DEFAULT 0,
  device_type TEXT,
  backed_up INTEGER DEFAULT 0,
  transports TEXT,
  created_at TEXT NOT NULL,
  last_used_at TEXT
);

CREATE TABLE IF NOT EXISTS public.webauthn_challenges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_identifier TEXT NOT NULL,
  role TEXT NOT NULL,
  type TEXT NOT NULL,
  challenge TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.user_sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  role TEXT NOT NULL,
  login_time BIGINT NOT NULL,
  expires_at BIGINT NOT NULL,
  is_valid INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS public.recovery_codes (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  user_identifier TEXT NOT NULL,
  code TEXT NOT NULL,
  purpose TEXT NOT NULL,
  expires_at BIGINT NOT NULL,
  used INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.face_templates (
  id TEXT PRIMARY KEY,
  usn TEXT UNIQUE NOT NULL,
  template_data TEXT NOT NULL,
  quality_score DOUBLE PRECISION NOT NULL,
  registered_at TEXT NOT NULL,
  last_verified_at TEXT
);

-- 3. Assignments, Code Execution & Evaluations
CREATE TABLE IF NOT EXISTS public.assignments (
  id TEXT PRIMARY KEY,
  faculty_id TEXT NOT NULL,
  faculty_name TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL,
  lab_number INTEGER NOT NULL,
  problem_statement TEXT NOT NULL,
  instructions TEXT,
  permitted_languages TEXT NOT NULL,
  max_marks INTEGER NOT NULL,
  execution_weight INTEGER NOT NULL DEFAULT 65,
  viva_weight INTEGER NOT NULL DEFAULT 20,
  journal_weight INTEGER NOT NULL DEFAULT 15,
  assigned_date TEXT NOT NULL,
  due_date TEXT NOT NULL,
  branch TEXT NOT NULL,
  semester INTEGER NOT NULL,
  batch TEXT NOT NULL DEFAULT 'all',
  slot_start_time TEXT DEFAULT '00:00',
  slot_end_time TEXT DEFAULT '23:59',
  slot_timezone_offset INTEGER DEFAULT 0,
  allocation_type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'published',
  sample_input TEXT,
  expected_output TEXT,
  is_locked INTEGER NOT NULL DEFAULT 0,
  locked_by TEXT,
  locked_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.assignment_allocations (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  student_usn TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.assignment_execution_counters (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  total_executions INTEGER NOT NULL DEFAULT 0,
  execution_penalty INTEGER NOT NULL DEFAULT 0,
  last_executed_at TEXT NOT NULL,
  UNIQUE(assignment_id, student_usn)
);

CREATE TABLE IF NOT EXISTS public.student_performance_evaluations (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  code_correctness_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  completion_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  activity_effort_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  timely_submission_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  originality_marks DOUBLE PRECISION NOT NULL DEFAULT 5,
  slot_attendance_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  record_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  conduction_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  quiz_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  copy_paste_penalty DOUBLE PRECISION NOT NULL DEFAULT 0,
  execution_weight INTEGER NOT NULL DEFAULT 65,
  viva_weight INTEGER NOT NULL DEFAULT 20,
  journal_weight INTEGER NOT NULL DEFAULT 15,
  lab_allocated_marks DOUBLE PRECISION NOT NULL DEFAULT 20,
  viva_allocated_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  allocated_total_marks DOUBLE PRECISION NOT NULL DEFAULT 20,
  allocated_earned_marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  has_allocated_viva INTEGER NOT NULL DEFAULT 0,
  code_verdict TEXT DEFAULT 'Pending',
  code_validation_reason TEXT,
  suitability_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  base_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  execution_count INTEGER NOT NULL DEFAULT 0,
  execution_penalty INTEGER NOT NULL DEFAULT 0,
  final_score DOUBLE PRECISION NOT NULL DEFAULT 0,
  flagged_suspicious INTEGER DEFAULT 0,
  flag_reason TEXT,
  active_seconds INTEGER DEFAULT 0,
  idle_seconds INTEGER DEFAULT 0,
  paste_count INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Pending',
  last_updated_at TEXT NOT NULL,
  UNIQUE(assignment_id, student_usn)
);

CREATE TABLE IF NOT EXISTS public.student_record_marks (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  marks DOUBLE PRECISION NOT NULL DEFAULT 0,
  max_marks DOUBLE PRECISION NOT NULL DEFAULT 15,
  remarks TEXT,
  uploaded_by TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(assignment_id, student_usn)
);

CREATE TABLE IF NOT EXISTS public.submissions (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  code TEXT NOT NULL,
  language TEXT NOT NULL,
  submitted_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Submitted',
  marks_obtained DOUBLE PRECISION,
  feedback TEXT,
  evaluated_at TEXT,
  evaluated_by TEXT,
  compilation_count INTEGER DEFAULT 0,
  execution_result TEXT,
  code_verdict TEXT DEFAULT 'Pending',
  suitability_score DOUBLE PRECISION DEFAULT 0,
  validation_reason TEXT
);

CREATE TABLE IF NOT EXISTS public.code_executions (
  id TEXT PRIMARY KEY,
  student_usn TEXT NOT NULL,
  assignment_id TEXT,
  language TEXT NOT NULL,
  code TEXT NOT NULL,
  status TEXT NOT NULL,
  output TEXT,
  error TEXT,
  execution_time_ms DOUBLE PRECISION,
  verdict TEXT,
  suitability_score DOUBLE PRECISION,
  validation_reason TEXT,
  created_at TEXT NOT NULL
);

-- 4. Quizzes & Viva Engine
CREATE TABLE IF NOT EXISTS public.quizzes (
  id TEXT PRIMARY KEY,
  faculty_id TEXT NOT NULL,
  faculty_name TEXT NOT NULL,
  title TEXT NOT NULL,
  instructions TEXT,
  question_link TEXT,
  branch TEXT NOT NULL,
  semester INTEGER NOT NULL,
  batch TEXT NOT NULL DEFAULT 'all',
  allocation_type TEXT NOT NULL,
  total_marks INTEGER NOT NULL,
  marks_per_question INTEGER NOT NULL,
  questions_per_student INTEGER,
  duration_minutes INTEGER NOT NULL,
  assigned_date TEXT,
  due_date TEXT,
  slot_start_time TEXT DEFAULT '00:00',
  slot_end_time TEXT DEFAULT '23:59',
  slot_timezone_offset INTEGER DEFAULT 0,
  start_time TEXT,
  end_time TEXT,
  status TEXT NOT NULL DEFAULT 'published',
  is_started INTEGER NOT NULL DEFAULT 0,
  started_by TEXT,
  started_at TEXT,
  is_ended INTEGER NOT NULL DEFAULT 0,
  ended_by TEXT,
  ended_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_questions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  question_text TEXT NOT NULL,
  question_image TEXT,
  question_link TEXT,
  options TEXT NOT NULL,
  correct_answer TEXT NOT NULL,
  marks INTEGER NOT NULL,
  order_num INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_allocations (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  student_usn TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_attempts (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  answers TEXT NOT NULL,
  score INTEGER NOT NULL,
  total_marks INTEGER NOT NULL,
  submitted_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.quiz_student_questions (
  id TEXT PRIMARY KEY,
  quiz_id TEXT NOT NULL,
  student_usn TEXT NOT NULL,
  question_ids TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(quiz_id, student_usn)
);

-- 5. Proctoring, Attendance & Absence Management
CREATE TABLE IF NOT EXISTS public.activity_sessions (
  id TEXT PRIMARY KEY,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  login_time TEXT NOT NULL,
  logout_time TEXT,
  last_heartbeat TEXT NOT NULL,
  active_seconds INTEGER DEFAULT 0,
  idle_seconds INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'Active'
);

CREATE TABLE IF NOT EXISTS public.activity_events (
  id TEXT PRIMARY KEY,
  session_id TEXT,
  student_usn TEXT NOT NULL,
  event_type TEXT NOT NULL,
  details TEXT,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.paste_events (
  id TEXT PRIMARY KEY,
  student_usn TEXT NOT NULL,
  assignment_id TEXT,
  character_count INTEGER NOT NULL,
  pasted_snippet TEXT NOT NULL,
  flagged_suspicious INTEGER DEFAULT 0,
  timestamp TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.system_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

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
  status TEXT NOT NULL DEFAULT 'Pending',
  faculty_id TEXT,
  faculty_name TEXT,
  faculty_comment TEXT,
  decided_by_faculty_id TEXT,
  decided_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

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

CREATE TABLE IF NOT EXISTS public.lab_attendance (
  id TEXT PRIMARY KEY,
  attendance_date TEXT NOT NULL,
  branch TEXT NOT NULL,
  semester INTEGER NOT NULL,
  batch TEXT NOT NULL,
  assignment_id TEXT NOT NULL DEFAULT 'SESSION',
  student_id TEXT,
  student_usn TEXT NOT NULL,
  student_name TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('Present', 'Absent')),
  lab_locked INTEGER NOT NULL DEFAULT 0,
  marked_by TEXT,
  remarks TEXT,
  updated_at TEXT NOT NULL,
  UNIQUE(student_usn, attendance_date, assignment_id)
);

CREATE TABLE IF NOT EXISTS public.lab_lock_schedules (
  id TEXT PRIMARY KEY,
  assignment_id TEXT NOT NULL DEFAULT 'SESSION',
  branch TEXT NOT NULL DEFAULT 'all',
  semester TEXT NOT NULL DEFAULT 'all',
  batch TEXT NOT NULL DEFAULT 'all',
  lock_date TEXT NOT NULL,
  slot_start_time TEXT NOT NULL,
  slot_end_time TEXT NOT NULL,
  timezone_offset INTEGER NOT NULL DEFAULT 0,
  reason TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.absence_makeup_allocations (
  id TEXT PRIMARY KEY,
  student_usn TEXT NOT NULL,
  absence_request_id TEXT,
  attendance_id TEXT,
  item_type TEXT NOT NULL CHECK(item_type IN ('lab', 'quiz')),
  item_id TEXT NOT NULL,
  absence_date TEXT,
  subject_name TEXT,
  faculty_id TEXT,
  faculty_name TEXT,
  note TEXT,
  created_at TEXT NOT NULL,
  UNIQUE(student_usn, item_type, item_id)
);

-- Indexes for fast lookups
CREATE INDEX IF NOT EXISTS idx_users_usn ON public.users(usn);
CREATE INDEX IF NOT EXISTS idx_users_faculty_id ON public.users(faculty_id);
CREATE INDEX IF NOT EXISTS idx_users_username ON public.users(username);
CREATE INDEX IF NOT EXISTS idx_users_email ON public.users(email);
CREATE INDEX IF NOT EXISTS idx_users_role_branch_sem ON public.users(role, branch, semester);
CREATE INDEX IF NOT EXISTS idx_face_templates_usn ON public.face_templates(usn);
CREATE INDEX IF NOT EXISTS idx_user_sessions_user_id ON public.user_sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_absence_student_id ON public.lab_absence_requests(student_id);
CREATE INDEX IF NOT EXISTS idx_absence_status ON public.lab_absence_requests(status);
CREATE INDEX IF NOT EXISTS idx_absence_branch_sem ON public.lab_absence_requests(branch, semester, batch);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON public.notifications(recipient_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS idx_lab_attendance_cohort ON public.lab_attendance(attendance_date, branch, semester, batch);
CREATE INDEX IF NOT EXISTS idx_lab_attendance_student ON public.lab_attendance(student_usn, attendance_date);
CREATE INDEX IF NOT EXISTS idx_lab_lock_sched_lookup ON public.lab_lock_schedules(is_active, lock_date, assignment_id);
CREATE INDEX IF NOT EXISTS idx_absence_makeup_student ON public.absence_makeup_allocations(student_usn, created_at);
CREATE INDEX IF NOT EXISTS idx_absence_makeup_item ON public.absence_makeup_allocations(item_type, item_id);
CREATE INDEX IF NOT EXISTS idx_quiz_student_questions_lookup ON public.quiz_student_questions(quiz_id, student_usn);

-- Enable Row Level Security (RLS) on every table.
-- Server-side requests using SUPABASE_SECRET_KEY (service_role) bypass RLS safely,
-- while direct browser/publishable-key access to sensitive data is blocked.
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.passkeys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webauthn_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.face_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assignment_execution_counters ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_performance_evaluations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.student_record_marks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.code_executions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quizzes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_attempts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quiz_student_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.activity_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.paste_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.system_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_absence_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_attendance ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.lab_lock_schedules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.absence_makeup_allocations ENABLE ROW LEVEL SECURITY;
