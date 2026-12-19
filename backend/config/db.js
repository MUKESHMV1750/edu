const { DatabaseSync } = require('node:sqlite');
const os = require('os');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');

const isServerless = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);
const dataDir = isServerless ? path.join(os.tmpdir(), 'sedms-data') : path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'sedms.db');
const db = new DatabaseSync(dbPath);

// Compatibility helper for node:sqlite (matches better-sqlite3 db.transaction API)
if (typeof db.transaction !== 'function') {
  db.transaction = (fn) => (...args) => {
    db.exec('BEGIN');
    try {
      const res = fn(...args);
      db.exec('COMMIT');
      return res;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        // Ignore rollback failure if already rolled back
      }
      throw err;
    }
  };
}

// Enable WAL locally (skip on serverless ephemeral /tmp filesystems) and tune SQLite performance
if (!isServerless) {
  try {
    db.exec('PRAGMA journal_mode = WAL;');
    db.exec('PRAGMA synchronous = NORMAL;');
  } catch {
    // Fallback to default journal mode if WAL is unsupported
  }
}
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA temp_store = MEMORY;');
db.exec('PRAGMA cache_size = -16000;');

function uuid() {
  return crypto.randomUUID();
}

function initializeSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      email TEXT UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('student', 'staff', 'admin')),
      full_name TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      must_change_password INTEGER NOT NULL DEFAULT 0,
      last_login_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS departments (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      hod_name TEXT,
      campus_lat REAL NOT NULL DEFAULT 11.3917,
      campus_lng REAL NOT NULL DEFAULT 79.7136,
      default_geofence_radius INTEGER NOT NULL DEFAULT 100,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS semesters (
      id TEXT PRIMARY KEY,
      semester_number INTEGER NOT NULL,
      name TEXT NOT NULL,
      academic_year TEXT NOT NULL,
      sections TEXT NOT NULL DEFAULT 'A,B',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(semester_number, academic_year)
    );

    CREATE TABLE IF NOT EXISTS staff (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      staff_id TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      department_code TEXT NOT NULL DEFAULT 'CSE',
      designation TEXT NOT NULL DEFAULT 'Assistant Professor',
      email TEXT NOT NULL,
      phone TEXT,
      subject_allocations TEXT DEFAULT '',
      semester_sections TEXT DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS subjects (
      id TEXT PRIMARY KEY,
      code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      department_code TEXT NOT NULL DEFAULT 'CSE',
      semester INTEGER NOT NULL,
      credits INTEGER NOT NULL DEFAULT 4,
      staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS students (
      id TEXT PRIMARY KEY,
      user_id TEXT UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      register_no TEXT UNIQUE NOT NULL,
      roll_no TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      department_code TEXT NOT NULL DEFAULT 'CSE',
      semester INTEGER NOT NULL,
      section TEXT NOT NULL DEFAULT 'A',
      dob TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      face_descriptor TEXT,
      face_registered INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Active',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS classrooms (
      id TEXT PRIMARY KEY,
      room_code TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      building TEXT NOT NULL DEFAULT 'CSE Block',
      floor TEXT DEFAULT '1st Floor',
      capacity INTEGER NOT NULL DEFAULT 60,
      latitude REAL NOT NULL DEFAULT 11.3917,
      longitude REAL NOT NULL DEFAULT 79.7136,
      geofence_radius INTEGER NOT NULL DEFAULT 80,
      equipment TEXT DEFAULT 'Smart Board, Projector, Wi-Fi',
      is_available INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetable (
      id TEXT PRIMARY KEY,
      department_code TEXT NOT NULL DEFAULT 'CSE',
      semester INTEGER NOT NULL,
      section TEXT NOT NULL,
      day_of_week TEXT NOT NULL,
      period_number INTEGER NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      staff_id TEXT REFERENCES staff(id) ON DELETE SET NULL,
      classroom_id TEXT REFERENCES classrooms(id) ON DELETE SET NULL,
      is_published INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS attendance_sessions (
      id TEXT PRIMARY KEY,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      custom_room_name TEXT,
      semester INTEGER NOT NULL,
      section TEXT NOT NULL,
      session_date TEXT NOT NULL,
      period_number INTEGER NOT NULL,
      pin_code TEXT NOT NULL,
      pin_expires_at TEXT NOT NULL,
      qr_token TEXT,
      require_qr INTEGER NOT NULL DEFAULT 0,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      geofence_radius INTEGER NOT NULL DEFAULT 80,
      status TEXT NOT NULL DEFAULT 'active',
      started_at TEXT NOT NULL DEFAULT (datetime('now')),
      ended_at TEXT
    );

    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('Present', 'Not Present')),
      location_verified INTEGER NOT NULL DEFAULT 0,
      distance_meters REAL,
      student_lat REAL,
      student_lng REAL,
      pin_verified INTEGER NOT NULL DEFAULT 0,
      face_verified INTEGER NOT NULL DEFAULT 0,
      face_confidence REAL,
      face_fallback_manual INTEGER NOT NULL DEFAULT 0,
      qr_verified INTEGER NOT NULL DEFAULT 0,
      marked_at TEXT NOT NULL DEFAULT (datetime('now')),
      corrected_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      correction_reason TEXT,
      corrected_at TEXT,
      UNIQUE(session_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS assignments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      year TEXT NOT NULL DEFAULT 'Year 2',
      semester INTEGER NOT NULL,
      section TEXT NOT NULL,
      file_name TEXT,
      file_path TEXT,
      file_size INTEGER,
      deadline TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'published',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS assignment_submissions (
      id TEXT PRIMARY KEY,
      assignment_id TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      remarks TEXT,
      status TEXT NOT NULL DEFAULT 'Submitted',
      grade TEXT,
      submitted_at TEXT NOT NULL DEFAULT (datetime('now')),
      reviewed_at TEXT,
      UNIQUE(assignment_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS classroom_bookings (
      id TEXT PRIMARY KEY,
      classroom_id TEXT NOT NULL REFERENCES classrooms(id) ON DELETE CASCADE,
      requested_by_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      requester_role TEXT NOT NULL,
      requester_name TEXT NOT NULL,
      booking_date TEXT NOT NULL,
      start_time TEXT NOT NULL,
      end_time TEXT NOT NULL,
      purpose TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Pending',
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      review_note TEXT,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS live_classes (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      staff_id TEXT NOT NULL REFERENCES staff(id) ON DELETE CASCADE,
      year TEXT NOT NULL DEFAULT 'Year 2',
      semester INTEGER NOT NULL,
      section TEXT NOT NULL,
      file_name TEXT,
      file_path TEXT,
      file_type TEXT,
      total_slides INTEGER NOT NULL DEFAULT 1,
      current_slide INTEGER NOT NULL DEFAULT 1,
      slides_json TEXT,
      session_code TEXT UNIQUE NOT NULL,
      status TEXT NOT NULL DEFAULT 'scheduled',
      started_at TEXT,
      ended_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS live_class_participants (
      id TEXT PRIMARY KEY,
      live_class_id TEXT NOT NULL REFERENCES live_classes(id) ON DELETE CASCADE,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      last_viewed_slide INTEGER NOT NULL DEFAULT 1,
      is_minimized INTEGER NOT NULL DEFAULT 0,
      is_online INTEGER NOT NULL DEFAULT 1,
      join_status TEXT NOT NULL DEFAULT 'approved',
      join_requested_at TEXT,
      join_reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      join_reviewed_at TEXT,
      exit_status TEXT NOT NULL DEFAULT 'none',
      exit_reason TEXT,
      exit_requested_at TEXT,
      exit_reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      exit_reviewed_at TEXT,
      exited_at TEXT,
      exit_attempts INTEGER NOT NULL DEFAULT 0,
      join_count INTEGER NOT NULL DEFAULT 1,
      rejoin_locked INTEGER NOT NULL DEFAULT 0,
      rejoin_status TEXT NOT NULL DEFAULT 'none',
      rejoin_reason TEXT,
      rejoin_requested_at TEXT,
      rejoin_reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      rejoin_reviewed_at TEXT,
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      last_active_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(live_class_id, student_id)
    );

    CREATE TABLE IF NOT EXISTS live_class_activities (
      id TEXT PRIMARY KEY,
      live_class_id TEXT NOT NULL REFERENCES live_classes(id) ON DELETE CASCADE,
      student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
      student_name TEXT,
      register_no TEXT,
      activity_type TEXT NOT NULL,
      details TEXT,
      attempt_number INTEGER,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS timetable_images (
      id TEXT PRIMARY KEY,
      department_code TEXT NOT NULL DEFAULT 'CSE',
      semester INTEGER NOT NULL,
      section TEXT NOT NULL DEFAULT 'A',
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      file_name TEXT NOT NULL,
      image_url TEXT NOT NULL,
      storage_type TEXT NOT NULL DEFAULT 'local',
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(department_code, semester, section, academic_year)
    );

    CREATE TABLE IF NOT EXISTS internal_marks (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      exam1_marks REAL NOT NULL DEFAULT 0,
      exam2_marks REAL NOT NULL DEFAULT 0,
      total_internal_mark REAL NOT NULL DEFAULT 0,
      is_published INTEGER NOT NULL DEFAULT 0,
      published_at TEXT,
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      correction_reason TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(student_id, subject_id, semester)
    );

    CREATE TABLE IF NOT EXISTS study_materials (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      subject_id TEXT NOT NULL REFERENCES subjects(id) ON DELETE CASCADE,
      semester INTEGER NOT NULL,
      category TEXT NOT NULL DEFAULT 'Lecture Notes',
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      file_size INTEGER,
      uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Announcement',
      target_role TEXT NOT NULL DEFAULT 'all',
      target_semester INTEGER,
      target_section TEXT,
      target_user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notification_reads (
      notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      read_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (notification_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS notification_dismissals (
      notification_id TEXT NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      dismissed_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (notification_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS students_portal_cards (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      logo_url TEXT,
      site_url TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS academic_reports (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      generated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      semester INTEGER NOT NULL,
      academic_year TEXT NOT NULL DEFAULT '2026-2027',
      report_type TEXT NOT NULL DEFAULT 'individual_pdf',
      summary_json TEXT,
      generated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_name TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT,
      entity_id TEXT,
      details TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS feedback_requests (
      id TEXT PRIMARY KEY,
      student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
      category TEXT NOT NULL DEFAULT 'Academic Request',
      subject TEXT NOT NULL,
      message TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'Open',
      response TEXT,
      responded_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      responded_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS department_events (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Workshop',
      event_date TEXT NOT NULL,
      venue TEXT NOT NULL,
      description TEXT,
      organizer TEXT DEFAULT 'Department of CSE',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_students_sem_sec_reg ON students(semester, section, register_no);
    CREATE INDEX IF NOT EXISTS idx_subjects_sem_staff ON subjects(semester, staff_id);
    CREATE INDEX IF NOT EXISTS idx_timetable_sem_sec_day ON timetable(semester, section, day_of_week, period_number);
    CREATE INDEX IF NOT EXISTS idx_att_sessions_sem_sec_status ON attendance_sessions(semester, section, status, started_at);
    CREATE INDEX IF NOT EXISTS idx_att_records_session_student ON attendance_records(session_id, student_id, status);
    CREATE INDEX IF NOT EXISTS idx_assignments_sem_sec_deadline ON assignments(semester, section, deadline);
    CREATE INDEX IF NOT EXISTS idx_assign_subs_assign_student ON assignment_submissions(assignment_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_live_classes_sem_sec_status ON live_classes(semester, section, status);
    CREATE INDEX IF NOT EXISTS idx_live_parts_class_student ON live_class_participants(live_class_id, student_id);
    CREATE INDEX IF NOT EXISTS idx_internal_marks_stu_sub_pub ON internal_marks(student_id, subject_id, semester, is_published);
    CREATE INDEX IF NOT EXISTS idx_notifications_created_role ON notifications(created_at, target_role, target_user_id);
    CREATE INDEX IF NOT EXISTS idx_notif_reads_user ON notification_reads(user_id, notification_id);
    CREATE INDEX IF NOT EXISTS idx_notif_dismiss_user ON notification_dismissals(user_id, notification_id);
    CREATE INDEX IF NOT EXISTS idx_portal_cards_sort ON students_portal_cards(sort_order, created_at);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_created_role ON audit_logs(created_at, actor_role);
  `);

  // Safe migration for existing SQLite databases
  const lcpCols = db.prepare('PRAGMA table_info(live_class_participants)').all().map((c) => c.name);
  const migrations = [
    ['exit_status', "TEXT NOT NULL DEFAULT 'none'"],
    ['exit_reason', 'TEXT'],
    ['exit_requested_at', 'TEXT'],
    ['exit_reviewed_by', 'TEXT'],
    ['exit_reviewed_at', 'TEXT'],
    ['exited_at', 'TEXT'],
    ['exit_attempts', 'INTEGER NOT NULL DEFAULT 0'],
    ['join_count', 'INTEGER NOT NULL DEFAULT 1'],
    ['rejoin_locked', 'INTEGER NOT NULL DEFAULT 0'],
    ['rejoin_status', "TEXT NOT NULL DEFAULT 'none'"],
    ['rejoin_reason', 'TEXT'],
    ['rejoin_requested_at', 'TEXT'],
    ['rejoin_reviewed_by', 'TEXT'],
    ['rejoin_reviewed_at', 'TEXT'],
    ['join_status', "TEXT NOT NULL DEFAULT 'approved'"],
    ['join_requested_at', 'TEXT'],
    ['join_reviewed_by', 'TEXT'],
    ['join_reviewed_at', 'TEXT'],
  ];
  migrations.forEach(([col, def]) => {
    if (!lcpCols.includes(col)) {
      db.exec(`ALTER TABLE live_class_participants ADD COLUMN ${col} ${def};`);
    }
  });

  const assignCols = db.prepare('PRAGMA table_info(assignments)').all().map((c) => c.name);
  if (!assignCols.includes('year')) {
    db.exec("ALTER TABLE assignments ADD COLUMN year TEXT NOT NULL DEFAULT 'Year 2';");
  }

  const portalCols = db.prepare('PRAGMA table_info(students_portal_cards)').all().map((c) => c.name);
  if (!portalCols.includes('sort_order')) {
    db.exec('ALTER TABLE students_portal_cards ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0;');
  }

  const sessCols = db.prepare('PRAGMA table_info(attendance_sessions)').all().map((c) => c.name);
  if (!sessCols.includes('custom_room_name')) {
    db.exec('ALTER TABLE attendance_sessions ADD COLUMN custom_room_name TEXT;');
  }

  // Ensure seeded default halls are strictly Phoenix '99 Hall & Smart Lecture Hall
  const legacyRooms = db.prepare("SELECT id, room_code FROM classrooms WHERE room_code IN ('CSE-101','CSE-102','CSE-LAB1','CSE-SEM')").all();
  if (legacyRooms.length > 0) {
    const byCode = Object.fromEntries(legacyRooms.map((r) => [r.room_code, r.id]));
    const smartId = byCode['CSE-101'] || legacyRooms[0].id;
    const phoenixId = byCode['CSE-SEM'] || byCode['CSE-102'] || (legacyRooms[1]?.id || smartId);

    if (smartId !== phoenixId) {
      db.prepare("UPDATE classrooms SET room_code = 'SMART-HALL', name = 'Smart Lecture Hall', capacity = 65 WHERE id = ?").run(smartId);
      db.prepare("UPDATE classrooms SET room_code = 'PHOENIX-99', name = 'Phoenix ''99 Hall', capacity = 150 WHERE id = ?").run(phoenixId);
      const toRemove = legacyRooms.map((r) => r.id).filter((id) => id !== smartId && id !== phoenixId);
      toRemove.forEach((oldId) => {
        db.prepare('UPDATE timetable SET classroom_id = ? WHERE classroom_id = ?').run(smartId, oldId);
        db.prepare('UPDATE attendance_sessions SET classroom_id = ? WHERE classroom_id = ?').run(smartId, oldId);
        db.prepare('UPDATE classroom_bookings SET classroom_id = ? WHERE classroom_id = ?').run(phoenixId, oldId);
        db.prepare('DELETE FROM classrooms WHERE id = ?').run(oldId);
      });
    }
  }
}

function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount > 0) return;

  console.log('Seeding Annamalai University CSE SEDMS database...');

  const adminId = uuid();
  const staff1UserId = uuid();
  const staff2UserId = uuid();
  const staff1Id = uuid();
  const staff2Id = uuid();

  const insertUser = db.prepare(`
    INSERT INTO users (id, username, email, password_hash, role, full_name, is_active, must_change_password)
    VALUES (?, ?, ?, ?, ?, ?, 1, ?)
  `);

  insertUser.run(adminId, 'admin', 'admin.cse@annamalai.edu', bcrypt.hashSync('Admin@2026', 10), 'admin', 'Dr. K. Rajendran (HOD - CSE)', 0);
  insertUser.run(staff1UserId, 'STF001', 'priya.cse@annamalai.edu', bcrypt.hashSync('Staff@2026', 10), 'staff', 'Dr. S. Priya', 0);
  insertUser.run(staff2UserId, 'STF002', 'karthik.cse@annamalai.edu', bcrypt.hashSync('Staff@2026', 10), 'staff', 'Prof. R. Karthik', 0);

  // Departments
  db.prepare(`
    INSERT INTO departments (id, code, name, hod_name, campus_lat, campus_lng, default_geofence_radius)
    VALUES (?, 'CSE', 'Computer Science Engineering', 'Dr. K. Rajendran', 11.3917, 79.7136, 100)
  `).run(uuid());

  // Semesters
  const semInsert = db.prepare(`INSERT INTO semesters (id, semester_number, name, academic_year, sections, is_active) VALUES (?, ?, ?, '2026-2027', 'A,B', 1)`);
  [1, 2, 3, 4, 5, 6, 7, 8].forEach((n) => semInsert.run(uuid(), n, `Semester ${n}`));

  // Staff
  const staffInsert = db.prepare(`
    INSERT INTO staff (id, user_id, staff_id, name, department_code, designation, email, phone, subject_allocations, semester_sections)
    VALUES (?, ?, ?, ?, 'CSE', ?, ?, ?, ?, ?)
  `);
  staffInsert.run(staff1Id, staff1UserId, 'STF001', 'Dr. S. Priya', 'Associate Professor', 'priya.cse@annamalai.edu', '9876543210', 'CS301, CS303', 'Sem 3 - A/B');
  staffInsert.run(staff2Id, staff2UserId, 'STF002', 'Prof. R. Karthik', 'Assistant Professor', 'karthik.cse@annamalai.edu', '9876543211', 'CS302, CS304, CS501', 'Sem 3 - A, Sem 5 - A');

  // Subjects
  const sub1Id = uuid();
  const sub2Id = uuid();
  const sub3Id = uuid();
  const sub4Id = uuid();
  const sub5Id = uuid();
  const subInsert = db.prepare(`INSERT INTO subjects (id, code, name, department_code, semester, credits, staff_id) VALUES (?, ?, ?, 'CSE', ?, ?, ?)`);
  subInsert.run(sub1Id, 'CS301', 'Data Structures', 3, 4, staff1Id);
  subInsert.run(sub2Id, 'CS302', 'Database Systems', 3, 4, staff2Id);
  subInsert.run(sub3Id, 'CS303', 'Operating Systems', 3, 4, staff1Id);
  subInsert.run(sub4Id, 'CS304', 'Computer Networks', 3, 3, staff2Id);
  subInsert.run(sub5Id, 'CS501', 'Machine Learning', 5, 4, staff2Id);

  // Classrooms (Only 2 Halls: Phoenix '99 Hall & Smart Lecture Hall)
  const room1Id = uuid();
  const room2Id = uuid();
  const roomInsert = db.prepare(`
    INSERT INTO classrooms (id, room_code, name, building, floor, capacity, latitude, longitude, geofence_radius, equipment, is_available)
    VALUES (?, ?, ?, 'CSE Academic Block', ?, ?, ?, ?, ?, ?, 1)
  `);
  roomInsert.run(room1Id, 'SMART-HALL', 'Smart Lecture Hall', '1st Floor', 65, 11.3917, 79.7136, 120, 'Interactive Smart Board, 4K Projector, Wi-Fi');
  roomInsert.run(room2Id, 'PHOENIX-99', "Phoenix '99 Hall", '3rd Floor', 150, 11.3916, 79.7138, 150, 'Stage, Dual Projectors, Audio System, Wi-Fi');

  // Students
  const demoStudents = [
    { reg: 'AU2026001', roll: 'CSE001', name: 'Arjun Krishnan', sem: 3, sec: 'A', dob: '2006-05-14', email: 'au2026001@annamalai.edu', firstLogin: 0 },
    { reg: 'AU2026002', roll: 'CSE002', name: 'Divya Bharathi', sem: 3, sec: 'A', dob: '2006-08-22', email: 'au2026002@annamalai.edu', firstLogin: 1 },
    { reg: 'AU2026003', roll: 'CSE003', name: 'Vigneshwaran M', sem: 3, sec: 'A', dob: '2006-03-10', email: 'au2026003@annamalai.edu', firstLogin: 1 },
    { reg: 'AU2026004', roll: 'CSE004', name: 'Keerthana S', sem: 3, sec: 'A', dob: '2006-11-02', email: 'au2026004@annamalai.edu', firstLogin: 0 },
    { reg: 'AU2026005', roll: 'CSE005', name: 'Praveen Kumar R', sem: 3, sec: 'A', dob: '2006-01-19', email: 'au2026005@annamalai.edu', firstLogin: 0 },
    { reg: 'AU2026006', roll: 'CSE006', name: 'Nandhini Devi', sem: 3, sec: 'B', dob: '2006-07-28', email: 'au2026006@annamalai.edu', firstLogin: 0 },
    { reg: 'AU2026007', roll: 'CSE007', name: 'Surya Prakash', sem: 5, sec: 'A', dob: '2005-09-12', email: 'au2026007@annamalai.edu', firstLogin: 0 },
  ];

  const stuIds = {};
  const stuInsert = db.prepare(`
    INSERT INTO students (id, user_id, register_no, roll_no, name, department_code, semester, section, dob, email, phone, academic_year, face_descriptor, face_registered, status)
    VALUES (?, ?, ?, ?, ?, 'CSE', ?, ?, ?, ?, '9000000000', '2026-2027', ?, ?, 'Active')
  `);

  demoStudents.forEach((s, idx) => {
    const uid = uuid();
    const sid = uuid();
    stuIds[s.reg] = sid;
    insertUser.run(uid, s.reg, s.email, bcrypt.hashSync(s.dob, 10), 'student', s.name, s.firstLogin);
    // Pre-register a deterministic demo face profile hash for AU2026001..003
    const demoDescriptor = idx < 3 ? JSON.stringify({ version: 1, registeredAt: new Date().toISOString(), signature: `AU-FACE-${s.reg}` }) : null;
    stuInsert.run(sid, uid, s.reg, s.roll, s.name, s.sem, s.sec, s.dob, s.email, demoDescriptor, idx < 3 ? 1 : 0);
  });

  // Timetable (Sem 3 Sec A, published)
  const ttInsert = db.prepare(`
    INSERT INTO timetable (id, department_code, semester, section, day_of_week, period_number, start_time, end_time, subject_id, staff_id, classroom_id, is_published)
    VALUES (?, 'CSE', 3, 'A', ?, ?, ?, ?, ?, ?, ?, 1)
  `);
  const periods = [
    ['Monday', 1, '09:00', '09:50', sub1Id, staff1Id, room1Id],
    ['Monday', 2, '09:55', '10:45', sub2Id, staff2Id, room1Id],
    ['Monday', 3, '11:00', '11:50', sub3Id, staff1Id, room2Id],
    ['Tuesday', 1, '09:00', '09:50', sub2Id, staff2Id, room1Id],
    ['Tuesday', 2, '09:55', '10:45', sub4Id, staff2Id, room2Id],
    ['Tuesday', 3, '11:00', '11:50', sub1Id, staff1Id, room1Id],
    ['Wednesday', 1, '09:00', '09:50', sub3Id, staff1Id, room1Id],
    ['Wednesday', 2, '09:55', '10:45', sub1Id, staff1Id, room1Id],
    ['Thursday', 1, '09:00', '09:50', sub4Id, staff2Id, room2Id],
    ['Thursday', 2, '09:55', '10:45', sub2Id, staff2Id, room1Id],
    ['Friday', 1, '09:00', '09:50', sub1Id, staff1Id, room1Id],
    ['Friday', 2, '09:55', '10:45', sub3Id, staff1Id, room2Id],
  ];
  periods.forEach((p) => ttInsert.run(uuid(), ...p));

  // Attendance historical sessions (20 sessions across CS301 & CS302 so percentages look realistic)
  const sessInsert = db.prepare(`
    INSERT INTO attendance_sessions (id, subject_id, staff_id, classroom_id, semester, section, session_date, period_number, pin_code, pin_expires_at, qr_token, require_qr, latitude, longitude, geofence_radius, status, started_at, ended_at)
    VALUES (?, ?, ?, ?, 3, 'A', ?, ?, ?, ?, ?, 0, 11.3917, 79.7136, 120, ?, ?, ?)
  `);
  const recInsert = db.prepare(`
    INSERT INTO attendance_records (id, session_id, student_id, status, location_verified, distance_meters, student_lat, student_lng, pin_verified, face_verified, face_confidence, qr_verified)
    VALUES (?, ?, ?, ?, ?, ?, 11.3917, 79.7136, ?, ?, ?, 0)
  `);

  const sem3Students = ['AU2026001', 'AU2026002', 'AU2026003', 'AU2026004', 'AU2026005'];
  for (let i = 0; i < 10; i++) {
    const dayStr = `2026-11-${String(10 + i).padStart(2, '0')}`;
    const sId1 = uuid();
    sessInsert.run(sId1, sub1Id, staff1Id, room1Id, dayStr, 1, '4821', `${dayStr}T10:00:00Z`, `QR-${sId1.slice(0, 6)}`, 'closed', `${dayStr}T09:00:00Z`, `${dayStr}T09:50:00Z`);
    const sId2 = uuid();
    sessInsert.run(sId2, sub2Id, staff2Id, room1Id, dayStr, 2, '7394', `${dayStr}T11:00:00Z`, `QR-${sId2.slice(0, 6)}`, 'closed', `${dayStr}T09:55:00Z`, `${dayStr}T10:45:00Z`);

    sem3Students.forEach((reg) => {
      // AU2026001: 17/20 = 85%; AU2026002: 14/20 = 70% (low attendance alert!)
      const p1 = reg === 'AU2026001' ? (i < 9 ? 'Present' : 'Not Present') : reg === 'AU2026002' ? (i < 7 ? 'Present' : 'Not Present') : (i % 5 === 0 ? 'Not Present' : 'Present');
      const p2 = reg === 'AU2026001' ? (i < 8 ? 'Present' : 'Not Present') : reg === 'AU2026002' ? (i < 7 ? 'Present' : 'Not Present') : (i % 4 === 0 ? 'Not Present' : 'Present');
      recInsert.run(uuid(), sId1, stuIds[reg], p1, p1 === 'Present' ? 1 : 0, p1 === 'Present' ? 14.5 : 240, p1 === 'Present' ? 1 : 0, p1 === 'Present' ? 1 : 0, p1 === 'Present' ? 0.94 : 0);
      recInsert.run(uuid(), sId2, stuIds[reg], p2, p2 === 'Present' ? 1 : 0, p2 === 'Present' ? 18.2 : 310, p2 === 'Present' ? 1 : 0, p2 === 'Present' ? 1 : 0, p2 === 'Present' ? 0.92 : 0);
    });
  }

  // Create 1 active live attendance session right now for instant testing
  const activeSessId = uuid();
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000).toISOString();
  sessInsert.run(activeSessId, sub1Id, staff1Id, room1Id, new Date().toISOString().slice(0, 10), 4, '2026', expiresAt, `AU-CSE-${activeSessId.slice(0, 8).toUpperCase()}`, 'active', new Date().toISOString(), null);

  // Internal Marks (published for Sem 3 Sec A)
  const marksInsert = db.prepare(`
    INSERT INTO internal_marks (id, student_id, subject_id, semester, academic_year, exam1_marks, exam2_marks, total_internal_mark, is_published, published_at, updated_by)
    VALUES (?, ?, ?, 3, '2026-2027', ?, ?, ?, 1, datetime('now'), ?)
  `);
  marksInsert.run(uuid(), stuIds['AU2026001'], sub1Id, 18, 20, 38, staff1UserId);
  marksInsert.run(uuid(), stuIds['AU2026001'], sub2Id, 17, 19, 36, staff2UserId);
  marksInsert.run(uuid(), stuIds['AU2026001'], sub3Id, 19, 18, 37, staff1UserId);
  marksInsert.run(uuid(), stuIds['AU2026002'], sub1Id, 15, 16, 31, staff1UserId);
  marksInsert.run(uuid(), stuIds['AU2026002'], sub2Id, 14, 15, 29, staff2UserId);
  marksInsert.run(uuid(), stuIds['AU2026003'], sub1Id, 19, 20, 39, staff1UserId);
  marksInsert.run(uuid(), stuIds['AU2026004'], sub1Id, 16, 17, 33, staff1UserId);
  marksInsert.run(uuid(), stuIds['AU2026005'], sub1Id, 17, 18, 35, staff1UserId);

  // Assignments
  const asg1Id = uuid();
  const asg2Id = uuid();
  const asgInsert = db.prepare(`
    INSERT INTO assignments (id, title, description, subject_id, staff_id, semester, section, deadline, status)
    VALUES (?, ?, ?, ?, ?, 3, 'A', ?, 'published')
  `);
  asgInsert.run(asg1Id, 'AVL Tree & Red-Black Tree Implementation', 'Implement insertion, deletion, and rotation balancing in C++ or Python with complexity analysis PDF.', sub1Id, staff1Id, new Date(Date.now() + 5 * 86400000).toISOString());
  asgInsert.run(asg2Id, 'ER Diagram & 3NF Normalization Case Study', 'Design a normalized relational schema for University Library Management up to BCNF.', sub2Id, staff2Id, new Date(Date.now() + 7 * 86400000).toISOString());

  // Classroom Bookings
  const bkInsert = db.prepare(`
    INSERT INTO classroom_bookings (id, classroom_id, requested_by_user_id, requester_role, requester_name, booking_date, start_time, end_time, purpose, status)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  bkInsert.run(uuid(), room2Id, staff1UserId, 'staff', 'Dr. S. Priya', new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10), '14:00', '16:00', 'AI & Data Structures Guest Lecture', 'Approved');
  bkInsert.run(uuid(), room1Id, db.prepare("SELECT user_id FROM students WHERE register_no='AU2026001'").get().user_id, 'student', 'Arjun Krishnan (AU2026001)', new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), '15:00', '16:30', 'CSE Coding Club Hackathon Prep', 'Pending');

  // Live PPT Class (active live session ready for students to join, minimize, close & resume!)
  const sampleSlides = [
    { slideNumber: 1, title: 'CS301: Trees & Balanced Search Structures', bullets: ['Annamalai University — Department of CSE', 'Instructor: Dr. S. Priya', 'Module 3: Binary Search Trees & AVL Rotations'] },
    { slideNumber: 2, title: 'Why Balanced Trees Matter', bullets: ['Unbalanced BST worst-case height is O(n)', 'AVL Trees maintain height balance factor in {-1, 0, +1}', 'Guarantees O(log n) search, insert, and delete'] },
    { slideNumber: 3, title: 'Four Types of AVL Rotations', bullets: ['LL Case → Single Right Rotation', 'RR Case → Single Left Rotation', 'LR Case → Left Rotation then Right Rotation', 'RL Case → Right Rotation then Left Rotation'] },
    { slideNumber: 4, title: 'Complexity & Applications', bullets: ['In-memory indexing and symbol tables', 'Database B+ Tree foundations', 'Live Q&A and Lab Exercise Overview'] }
  ];
  db.prepare(`
    INSERT INTO live_classes (id, title, subject_id, staff_id, semester, section, file_name, file_type, total_slides, current_slide, slides_json, session_code, status, started_at)
    VALUES (?, 'AVL Trees & Rotations Live Session', ?, ?, 3, 'A', 'AVL_Trees_Lecture3.pptx', 'pptx', 4, 1, ?, 'CSE-LIVE-301', 'live', datetime('now'))
  `).run(uuid(), sub1Id, staff1Id, JSON.stringify(sampleSlides));

  // Study Materials
  const matInsert = db.prepare(`
    INSERT INTO study_materials (id, title, description, subject_id, semester, category, file_name, file_path, file_size, uploaded_by)
    VALUES (?, ?, ?, ?, 3, ?, ?, ?, 102400, ?)
  `);
  matInsert.run(uuid(), 'Unit 1-3 Data Structures Complete Notes', 'Comprehensive lecture notes covering Arrays, Linked Lists, Stacks, Queues, and Trees.', sub1Id, 'Lecture Notes', 'CS301_Unit1_3_Notes.pdf', '', staff1UserId);
  matInsert.run(uuid(), 'DBMS Previous Year Question Bank', 'Annamalai University CSE Sem 3 solved question papers (2022-2025).', sub2Id, 'Question Papers', 'CS302_Question_Bank.pdf', '', staff2UserId);

  // Notifications
  const notifInsert = db.prepare(`
    INSERT INTO notifications (id, title, message, category, target_role, target_semester, target_section, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  notifInsert.run(uuid(), 'Midterm Exam 1 & 2 Marks Published', 'Semester 3 internal examination marks for CS301, CS302, and CS303 have been published. Download your Academic Report PDF from the dashboard.', 'Exam', 'student', 3, 'A', staff1UserId);
  notifInsert.run(uuid(), 'Low Attendance Advisory (< 75%)', 'Students with attendance below 75% are advised to meet their respective faculty mentors before the end-semester exam registration.', 'Attendance', 'student', 3, null, adminId);
  notifInsert.run(uuid(), 'CSE Technical Symposium 2026', 'Department of CSE invites project abstracts for InnoFest 2026 by next Friday.', 'Event', 'all', null, null, adminId);

  // Department Events
  const evtInsert = db.prepare(`
    INSERT INTO department_events (id, title, category, event_date, venue, description, organizer, created_by)
    VALUES (?, ?, ?, ?, ?, ?, 'Department of CSE, Annamalai University', ?)
  `);
  evtInsert.run(uuid(), 'Full-Stack Cloud & AI Workshop', 'Workshop', new Date(Date.now() + 6 * 86400000).toISOString(), 'CSE Seminar Hall', 'Hands-on workshop on React, Node.js, Supabase, and Computer Vision.', adminId);
  evtInsert.run(uuid(), 'Final Year Project Phase-I Review', 'Project Review', new Date(Date.now() + 12 * 86400000).toISOString(), 'CSE Smart Hall 101', 'Mandatory review for all CSE teams with faculty panel.', staff1UserId);

  // System Settings
  const setInsert = db.prepare(`INSERT INTO system_settings (key, value) VALUES (?, ?)`);
  setInsert.run('institution_name', 'Annamalai University');
  setInsert.run('department_name', 'Department of Computer Science Engineering (CSE)');
  setInsert.run('academic_year', '2026-2027');
  setInsert.run('min_attendance_threshold', '75');
  setInsert.run('default_geofence_radius', '120');
  setInsert.run('pin_expiry_minutes', '15');

  // Initial Audit Log
  db.prepare(`
    INSERT INTO audit_logs (id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, details)
    VALUES (?, ?, 'Dr. K. Rajendran (HOD - CSE)', 'admin', 'SYSTEM_INITIALIZED', 'system', 'sedms', 'Seeded Annamalai University CSE SEDMS workspace')
  `).run(uuid(), adminId);
}

initializeSchema();
if (!isServerless) {
  seedDatabase();
}

module.exports = {
  db,
  uuid,
  seedDatabase,
};
