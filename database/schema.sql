-- ============================================================================
-- Student Engineering Department Management System (SEDMS)
-- Annamalai University - Department of Computer Science Engineering (CSE)
-- PostgreSQL / Supabase Complete Database Schema
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 1. users: Login and role information
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  username VARCHAR(100) UNIQUE NOT NULL,
  email VARCHAR(150) UNIQUE,
  password_hash TEXT NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'staff', 'admin')),
  full_name VARCHAR(150) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  must_change_password BOOLEAN NOT NULL DEFAULT FALSE,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. departments: Department details
CREATE TABLE IF NOT EXISTS departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(20) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  hod_name VARCHAR(150),
  campus_lat DOUBLE PRECISION NOT NULL DEFAULT 11.3917,
  campus_lng DOUBLE PRECISION NOT NULL DEFAULT 79.7136,
  default_geofence_radius INTEGER NOT NULL DEFAULT 100,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. semesters: Semester and academic year
CREATE TABLE IF NOT EXISTS semesters (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  semester_number INTEGER NOT NULL CHECK (semester_number BETWEEN 1 AND 8),
  name VARCHAR(60) NOT NULL,
  academic_year VARCHAR(20) NOT NULL,
  sections TEXT NOT NULL DEFAULT 'A,B',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(semester_number, academic_year)
);

-- 4. staff: Staff profile and department
CREATE TABLE IF NOT EXISTS staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  staff_id VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  department_code VARCHAR(20) NOT NULL DEFAULT 'CSE',
  designation VARCHAR(120) NOT NULL DEFAULT 'Assistant Professor',
  email VARCHAR(150) NOT NULL,
  phone VARCHAR(30),
  subject_allocations TEXT DEFAULT '',
  semester_sections TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. subjects: Subject information
CREATE TABLE IF NOT EXISTS subjects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(30) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  department_code VARCHAR(20) NOT NULL DEFAULT 'CSE',
  semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 8),
  credits INTEGER NOT NULL DEFAULT 4,
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. students: Student profile and register number
CREATE TABLE IF NOT EXISTS students (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  register_no VARCHAR(50) UNIQUE NOT NULL,
  roll_no VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  department_code VARCHAR(20) NOT NULL DEFAULT 'CSE',
  semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 8),
  section VARCHAR(10) NOT NULL DEFAULT 'A',
  dob VARCHAR(20) NOT NULL,
  email VARCHAR(150),
  phone VARCHAR(30),
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  face_descriptor TEXT,
  face_registered BOOLEAN NOT NULL DEFAULT FALSE,
  status VARCHAR(20) NOT NULL DEFAULT 'Active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. classrooms: Classroom information & GPS geofence coordinates
CREATE TABLE IF NOT EXISTS classrooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  room_code VARCHAR(40) UNIQUE NOT NULL,
  name VARCHAR(120) NOT NULL,
  building VARCHAR(120) NOT NULL DEFAULT 'CSE Block',
  floor VARCHAR(30) DEFAULT '1st Floor',
  capacity INTEGER NOT NULL DEFAULT 60,
  latitude DOUBLE PRECISION NOT NULL DEFAULT 11.3917,
  longitude DOUBLE PRECISION NOT NULL DEFAULT 79.7136,
  geofence_radius INTEGER NOT NULL DEFAULT 80,
  equipment TEXT DEFAULT 'Smart Board, Projector, Wi-Fi',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. timetable: Timetable records
CREATE TABLE IF NOT EXISTS timetable (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code VARCHAR(20) NOT NULL DEFAULT 'CSE',
  semester INTEGER NOT NULL,
  section VARCHAR(10) NOT NULL,
  day_of_week VARCHAR(15) NOT NULL CHECK (day_of_week IN ('Monday','Tuesday','Wednesday','Thursday','Friday','Saturday')),
  period_number INTEGER NOT NULL CHECK (period_number BETWEEN 1 AND 8),
  start_time VARCHAR(15) NOT NULL,
  end_time VARCHAR(15) NOT NULL,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  staff_id UUID REFERENCES staff(id) ON DELETE SET NULL,
  classroom_id UUID REFERENCES classrooms(id) ON DELETE SET NULL,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 9. attendance_sessions: Attendance sessions created by staff
CREATE TABLE IF NOT EXISTS attendance_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  classroom_id UUID NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  custom_room_name VARCHAR(120),
  semester INTEGER NOT NULL,
  section VARCHAR(10) NOT NULL,
  session_date DATE NOT NULL,
  period_number INTEGER NOT NULL,
  pin_code VARCHAR(12) NOT NULL,
  pin_expires_at TIMESTAMPTZ NOT NULL,
  qr_token VARCHAR(120),
  require_qr BOOLEAN NOT NULL DEFAULT FALSE,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  geofence_radius INTEGER NOT NULL DEFAULT 80,
  status VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

-- 10. attendance_records: Student attendance and verification
CREATE TABLE IF NOT EXISTS attendance_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL CHECK (status IN ('Present', 'Not Present')),
  location_verified BOOLEAN NOT NULL DEFAULT FALSE,
  distance_meters DOUBLE PRECISION,
  student_lat DOUBLE PRECISION,
  student_lng DOUBLE PRECISION,
  pin_verified BOOLEAN NOT NULL DEFAULT FALSE,
  face_verified BOOLEAN NOT NULL DEFAULT FALSE,
  face_confidence DOUBLE PRECISION,
  face_fallback_manual BOOLEAN NOT NULL DEFAULT FALSE,
  qr_verified BOOLEAN NOT NULL DEFAULT FALSE,
  marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  corrected_by UUID REFERENCES users(id) ON DELETE SET NULL,
  correction_reason TEXT,
  corrected_at TIMESTAMPTZ,
  UNIQUE(session_id, student_id)
);

-- 11. assignments: Assignment information
CREATE TABLE IF NOT EXISTS assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  year VARCHAR(40) NOT NULL DEFAULT 'Year 2',
  semester INTEGER NOT NULL,
  section VARCHAR(10) NOT NULL,
  file_name VARCHAR(255),
  file_path TEXT,
  file_size INTEGER,
  deadline TIMESTAMPTZ NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'published' CHECK (status IN ('draft', 'published', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. assignment_submissions: Student submissions
CREATE TABLE IF NOT EXISTS assignment_submissions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id UUID NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  file_name VARCHAR(255) DEFAULT '',
  file_path TEXT DEFAULT '',
  file_size INTEGER,
  remarks TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'Submitted' CHECK (status IN ('Submitted', 'Reviewed', 'Late')),
  grade VARCHAR(20),
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  reviewed_at TIMESTAMPTZ,
  UNIQUE(assignment_id, student_id)
);

-- 13. classroom_bookings: Booking requests and approvals
CREATE TABLE IF NOT EXISTS classroom_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classroom_id UUID NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
  requested_by_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  requester_role VARCHAR(20) NOT NULL,
  requester_name VARCHAR(150) NOT NULL,
  booking_date DATE NOT NULL,
  start_time VARCHAR(15) NOT NULL,
  end_time VARCHAR(15) NOT NULL,
  purpose TEXT NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected', 'Cancelled')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  review_note TEXT,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. live_classes: PPT class sessions
CREATE TABLE IF NOT EXISTS live_classes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
  semester INTEGER NOT NULL,
  section VARCHAR(10) NOT NULL,
  file_name VARCHAR(255),
  file_path TEXT,
  file_type VARCHAR(20),
  total_slides INTEGER NOT NULL DEFAULT 1,
  current_slide INTEGER NOT NULL DEFAULT 1,
  slides_json JSONB,
  session_code VARCHAR(30) UNIQUE NOT NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'scheduled' CHECK (status IN ('scheduled', 'live', 'ended')),
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 15. live_class_participants: Student join/resume information
CREATE TABLE IF NOT EXISTS live_class_participants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  live_class_id UUID NOT NULL REFERENCES live_classes(id) ON DELETE CASCADE,
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  last_viewed_slide INTEGER NOT NULL DEFAULT 1,
  is_minimized BOOLEAN NOT NULL DEFAULT FALSE,
  is_online BOOLEAN NOT NULL DEFAULT TRUE,
  join_status VARCHAR(20) NOT NULL DEFAULT 'approved',
  join_requested_at TIMESTAMPTZ,
  join_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  join_reviewed_at TIMESTAMPTZ,
  exit_status VARCHAR(20) NOT NULL DEFAULT 'none',
  exit_reason TEXT,
  exit_requested_at TIMESTAMPTZ,
  exit_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  exit_reviewed_at TIMESTAMPTZ,
  exited_at TIMESTAMPTZ,
  exit_attempts INTEGER NOT NULL DEFAULT 0,
  join_count INTEGER NOT NULL DEFAULT 1,
  rejoin_locked BOOLEAN NOT NULL DEFAULT FALSE,
  rejoin_status VARCHAR(20) NOT NULL DEFAULT 'none',
  rejoin_reason TEXT,
  rejoin_requested_at TIMESTAMPTZ,
  rejoin_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  rejoin_reviewed_at TIMESTAMPTZ,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_active_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(live_class_id, student_id)
);

CREATE TABLE IF NOT EXISTS live_class_activities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  live_class_id UUID NOT NULL REFERENCES live_classes(id) ON DELETE CASCADE,
  student_id UUID REFERENCES students(id) ON DELETE CASCADE,
  student_name VARCHAR(150),
  register_no VARCHAR(50),
  activity_type VARCHAR(50) NOT NULL,
  details TEXT,
  attempt_number INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Timetable uploaded images (Supabase Storage / local fallback)
CREATE TABLE IF NOT EXISTS timetable_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_code VARCHAR(20) NOT NULL DEFAULT 'CSE',
  semester INTEGER NOT NULL CHECK (semester BETWEEN 1 AND 8),
  section VARCHAR(10) NOT NULL DEFAULT 'A',
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  file_name VARCHAR(255) NOT NULL,
  image_url TEXT NOT NULL,
  storage_type VARCHAR(20) NOT NULL DEFAULT 'local',
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(department_code, semester, section, academic_year)
);

-- 16. internal_marks: Midterm examination marks
CREATE TABLE IF NOT EXISTS internal_marks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  semester INTEGER NOT NULL,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  exam1_marks NUMERIC(5,2) NOT NULL DEFAULT 0,
  exam2_marks NUMERIC(5,2) NOT NULL DEFAULT 0,
  total_internal_mark NUMERIC(5,2) NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT FALSE,
  published_at TIMESTAMPTZ,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  correction_reason TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(student_id, subject_id, semester)
);

-- 17. study_materials: Academic resources
CREATE TABLE IF NOT EXISTS study_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  description TEXT,
  subject_id UUID NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
  semester INTEGER NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'Lecture Notes',
  file_name VARCHAR(255) DEFAULT '',
  file_path TEXT DEFAULT '',
  file_size INTEGER,
  uploaded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 18. notifications: Student and staff notifications
CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  category VARCHAR(40) NOT NULL DEFAULT 'Announcement',
  target_role VARCHAR(20) NOT NULL DEFAULT 'all',
  target_semester INTEGER,
  target_section VARCHAR(10),
  target_user_id UUID REFERENCES users(id) ON DELETE CASCADE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS notification_dismissals (
  notification_id UUID NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  dismissed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (notification_id, user_id)
);

CREATE TABLE IF NOT EXISTS students_portal_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  logo_url TEXT,
  site_url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 19. academic_reports: Report generation records
CREATE TABLE IF NOT EXISTS academic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  generated_by_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  semester INTEGER NOT NULL,
  academic_year VARCHAR(20) NOT NULL DEFAULT '2026-2027',
  report_type VARCHAR(40) NOT NULL DEFAULT 'individual_pdf',
  summary_json JSONB,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 20. audit_logs: System activity history
CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  actor_name VARCHAR(150),
  actor_role VARCHAR(20),
  action VARCHAR(120) NOT NULL,
  entity_type VARCHAR(60),
  entity_id VARCHAR(120),
  details TEXT,
  ip_address VARCHAR(60),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Additional operational tables
CREATE TABLE IF NOT EXISTS feedback_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  category VARCHAR(50) NOT NULL DEFAULT 'Academic Request',
  subject VARCHAR(200) NOT NULL,
  message TEXT NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'In Review', 'Resolved', 'Closed')),
  response TEXT,
  responded_by UUID REFERENCES users(id) ON DELETE SET NULL,
  responded_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS department_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(200) NOT NULL,
  category VARCHAR(50) NOT NULL DEFAULT 'Workshop',
  event_date TIMESTAMPTZ NOT NULL,
  venue VARCHAR(150) NOT NULL,
  description TEXT,
  organizer VARCHAR(150) DEFAULT 'Department of CSE',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS system_settings (
  key VARCHAR(80) PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Helpful Indexes
CREATE INDEX IF NOT EXISTS idx_students_reg ON students(register_no);
CREATE INDEX IF NOT EXISTS idx_students_sem_sec ON students(semester, section);
CREATE INDEX IF NOT EXISTS idx_attendance_session_date ON attendance_sessions(session_date, semester, section);
CREATE INDEX IF NOT EXISTS idx_attendance_records_student ON attendance_records(student_id);
CREATE INDEX IF NOT EXISTS idx_internal_marks_student ON internal_marks(student_id, semester);
CREATE INDEX IF NOT EXISTS idx_timetable_sem_sec ON timetable(semester, section, day_of_week);
CREATE INDEX IF NOT EXISTS idx_bookings_classroom_date ON classroom_bookings(classroom_id, booking_date);
CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);

-- Safe idempotent column additions if upgrading an existing Supabase project
ALTER TABLE IF EXISTS assignments ADD COLUMN IF NOT EXISTS year VARCHAR(40) NOT NULL DEFAULT 'Year 2';
ALTER TABLE IF EXISTS attendance_sessions ADD COLUMN IF NOT EXISTS custom_room_name VARCHAR(120);
ALTER TABLE IF EXISTS live_class_participants DROP CONSTRAINT IF EXISTS live_class_participants_exit_status_check;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS join_status VARCHAR(20) NOT NULL DEFAULT 'approved';
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS join_requested_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS join_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS join_reviewed_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS exit_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS join_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_locked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_status VARCHAR(20) NOT NULL DEFAULT 'none';
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_reason TEXT;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_requested_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE IF EXISTS live_class_participants ADD COLUMN IF NOT EXISTS rejoin_reviewed_at TIMESTAMPTZ;
ALTER TABLE IF EXISTS study_materials ALTER COLUMN file_name DROP NOT NULL;
ALTER TABLE IF EXISTS study_materials ALTER COLUMN file_path DROP NOT NULL;
ALTER TABLE IF EXISTS students_portal_cards ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 0;
