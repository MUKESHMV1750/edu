const test = require('node:test');
const assert = require('node:assert/strict');
const { server } = require('../server');

let baseUrl = '';

test.before(async () => {
  await new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

async function apiJson(path, { method = 'GET', token = '', body = null } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

test('Health, 6-Second Logout Unlock, Role Logins, and RBAC Enforcement', async () => {
  const health = await apiJson('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.status, 'ok');

  // Student login (DD-MM-YYYY DOB format) -> keeps session valid & sets 6s logoutUnlockAt
  const stuLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'AU2026001', password: '14-05-2006', role: 'student' },
  });
  assert.equal(stuLogin.status, 200);
  assert.ok(stuLogin.data.token);
  assert.ok(stuLogin.data.logoutUnlockAt);
  const unlockSec = (stuLogin.data.logoutUnlockAt - Date.now()) / 1000;
  assert.ok(unlockSec > 3 && unlockSec <= 6.5, `Expected ~6s logout unlock, got ${unlockSec}s`);
  const sessionHours = (stuLogin.data.sessionExpiresAt - Date.now()) / 3600000;
  assert.ok(sessionHours > 1, 'Expected student JWT to stay active after 6s');
  const stuToken = stuLogin.data.token;

  // Student should be blocked from staff-only student list
  const forbidden = await apiJson('/api/people/students', { token: stuToken });
  assert.equal(forbidden.status, 403);

  // Removed face registration endpoint must no longer be active
  const removedFace = await apiJson('/api/auth/register-face', {
    method: 'POST',
    token: stuToken,
    body: { imageBase64: 'test' },
  });
  assert.equal(removedFace.status, 404);

  // Staff & Admin logins remain functional
  const staffLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'STF001', password: 'Staff@2026', role: 'staff' },
  });
  assert.equal(staffLogin.status, 200);
  assert.ok(staffLogin.data.token);

  const adminLogin = await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'admin', password: 'Admin@2026', role: 'admin' },
  });
  assert.equal(adminLogin.status, 200);
  assert.ok(adminLogin.data.token);
});

test('Location + PIN Attendance Verification (Without Face Recognition)', async () => {
  const staffToken = (await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'STF001', password: 'Staff@2026', role: 'staff' },
  })).data.token;

  const stuToken = (await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'AU2026003', password: '2006-03-10', role: 'student' },
  })).data.token;

  const subjects = (await apiJson('/api/department/subjects', { token: staffToken })).data.subjects;
  const classrooms = (await apiJson('/api/bookings/classrooms', { token: staffToken })).data.classrooms;

  const sessionRes = await apiJson('/api/attendance/sessions', {
    method: 'POST',
    token: staffToken,
    body: {
      subjectId: subjects[0].id,
      classroomId: classrooms[0].id,
      semester: 3,
      section: 'A',
      periodNumber: 7,
      geofenceRadius: 100,
    },
  });
  assert.equal(sessionRes.status, 201);
  const session = sessionRes.data.session;

  // Student PIN & QR lookup must auto-fill Subject, Hall, Date, and Time
  const pinLookup = await apiJson(`/api/attendance/lookup-pin?pin=${session.pin_code}`, { token: stuToken });
  assert.equal(pinLookup.status, 200);
  assert.ok(pinLookup.data.session.subject_label);
  assert.ok(pinLookup.data.session.hall_label);
  assert.ok(pinLookup.data.session.session_date);
  assert.ok(pinLookup.data.session.time_label);

  const qrLookup = await apiJson(`/api/attendance/lookup-pin?qr=${session.qr_token}`, { token: stuToken });
  assert.equal(qrLookup.status, 200);
  assert.equal(qrLookup.data.session.id, session.id);

  const badPinLookup = await apiJson('/api/attendance/lookup-pin?pin=0000', { token: stuToken });
  assert.equal(badPinLookup.status, 404);

  // Outside geofence must be rejected & marked Not Present
  const farSubmit = await apiJson('/api/attendance/mark', {
    method: 'POST',
    token: stuToken,
    body: {
      sessionId: session.id,
      latitude: 11.4917,
      longitude: 79.8136,
      pinCode: session.pin_code,
    },
  });
  assert.equal(farSubmit.status, 403);
  assert.equal(farSubmit.data.status, 'Not Present');

  // Inside geofence + valid PIN must succeed without any face recognition fields
  const validSubmit = await apiJson('/api/attendance/mark', {
    method: 'POST',
    token: stuToken,
    body: {
      sessionId: session.id,
      latitude: session.latitude,
      longitude: session.longitude,
      pinCode: session.pin_code,
    },
  });
  assert.equal(validSubmit.status, 200);
  assert.equal(validSubmit.data.status, 'Present');

  // Student cannot delete attendance session; staff can delete it
  const stuDelete = await apiJson(`/api/attendance/sessions/${session.id}`, {
    method: 'DELETE',
    token: stuToken,
  });
  assert.equal(stuDelete.status, 403);

  const staffDelete = await apiJson(`/api/attendance/sessions/${session.id}`, {
    method: 'DELETE',
    token: staffToken,
  });
  assert.equal(staffDelete.status, 200);
  assert.equal(staffDelete.data.id, session.id);

  const lookupDeleted = await apiJson(`/api/attendance/lookup-pin?pin=${session.pin_code}`, { token: stuToken });
  assert.equal(lookupDeleted.status, 404);

  const deleteMissing = await apiJson(`/api/attendance/sessions/${session.id}`, {
    method: 'DELETE',
    token: staffToken,
  });
  assert.equal(deleteMissing.status, 404);
});

test('Staff Timetable Image Upload & Student View, Live Class Approval-Based Exit, and Reports', async () => {
  const staffToken = (await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'STF001', password: 'Staff@2026', role: 'staff' },
  })).data.token;

  const stuToken = (await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'AU2026001', password: '2006-05-14', role: 'student' },
  })).data.token;

  // 1. Staff uploads Timetable Image (1x1 PNG)
  const pngBytes = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64'
  );
  const fd = new FormData();
  fd.append('file', new Blob([pngBytes], { type: 'image/png' }), 'sem3_a_timetable.png');
  fd.append('semester', '3');
  fd.append('section', 'A');
  fd.append('academicYear', '2026-2027');

  const uploadRes = await fetch(`${baseUrl}/api/timetable/images`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${staffToken}` },
    body: fd,
  });
  assert.ok([200, 201].includes(uploadRes.status));
  const uploaded = await uploadRes.json();
  assert.ok(uploaded.image?.image_url);

  // Student fetches uploaded timetable image for Sem 3 Sec A
  const stuImages = await apiJson('/api/timetable/images', { token: stuToken });
  assert.equal(stuImages.status, 200);
  assert.ok(stuImages.data.images.length >= 1);
  assert.equal(stuImages.data.images[0].semester, 3);
  assert.equal(stuImages.data.images[0].section, 'A');

  // 2. PPT Live Class One-Time Join, Slide Sync, 2-Attempt Exit Request, Staff Approval, and Activity Feed
  const subjectsForLive = (await apiJson('/api/department/subjects', { token: staffToken })).data.subjects;
  const createLiveRes = await apiJson('/api/live-classes', {
    method: 'POST',
    token: staffToken,
    body: {
      title: `Sync Test Live ${Date.now()}`,
      subjectId: subjectsForLive[0].id,
      semester: 3,
      section: 'A',
      startImmediately: true,
    },
  });
  assert.equal(createLiveRes.status, 201);
  const liveCls = createLiveRes.data.liveClass;

  const joinRes = await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stuToken });
  assert.equal(joinRes.status, 200);
  const participantId = joinRes.data.participantState.id;

  const slideSyncRes = await apiJson(`/api/live-classes/${liveCls.id}/slide`, {
    method: 'POST',
    token: staffToken,
    body: { slideNumber: 2 },
  });
  assert.equal(slideSyncRes.status, 200);
  assert.equal(slideSyncRes.data.currentSlide, 2);

  // Attempt 1 -> Rejected
  const reqExit1 = await apiJson(`/api/live-classes/${liveCls.id}/request-exit`, {
    method: 'POST',
    token: stuToken,
    body: { reason: 'Medical checkup' },
  });
  assert.equal(reqExit1.status, 200);
  assert.equal(reqExit1.data.participantState.exit_status, 'pending');
  assert.equal(reqExit1.data.participantState.exit_attempts, 1);

  const rejectRes1 = await apiJson(`/api/live-classes/${liveCls.id}/exit-decision`, {
    method: 'POST',
    token: staffToken,
    body: { participantId, decision: 'rejected' },
  });
  assert.equal(rejectRes1.status, 200);
  assert.equal(rejectRes1.data.participantState.exit_status, 'rejected');

  // Attempt 2 -> Approved (and verify 3rd attempt is blocked if rejected)
  const reqExit2 = await apiJson(`/api/live-classes/${liveCls.id}/request-exit`, {
    method: 'POST',
    token: stuToken,
    body: { reason: 'Emergency' },
  });
  assert.equal(reqExit2.status, 200);
  assert.equal(reqExit2.data.participantState.exit_attempts, 2);

  const rejectRes2 = await apiJson(`/api/live-classes/${liveCls.id}/exit-decision`, {
    method: 'POST',
    token: staffToken,
    body: { participantId, decision: 'rejected' },
  });
  assert.equal(rejectRes2.status, 200);

  const reqExit3Blocked = await apiJson(`/api/live-classes/${liveCls.id}/request-exit`, {
    method: 'POST',
    token: stuToken,
    body: { reason: 'Attempt 3 should fail' },
  });
  assert.equal(reqExit3Blocked.status, 403);

  const approveRes = await apiJson(`/api/live-classes/${liveCls.id}/exit-decision`, {
    method: 'POST',
    token: staffToken,
    body: { participantId, decision: 'approved' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.participantState.exit_status, 'approved');

  // Student cannot rejoin after Staff approved exit (1 join per session)
  const rejoinBlocked = await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stuToken });
  assert.equal(rejoinBlocked.status, 403);

  const activityRes = await apiJson('/api/live-classes/activity', { token: staffToken });
  assert.equal(activityRes.status, 200);
  assert.ok(activityRes.data.activities.length >= 1);

  // Test 3-exit warning / lock & Staff rejoin approval on a 2nd student (AU2026003)
  const stu3Token = (await apiJson('/api/auth/login', {
    method: 'POST',
    body: { identifier: 'AU2026003', password: '2006-03-10', role: 'student' },
  })).data.token;
  const join3 = await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stu3Token });
  assert.equal(join3.status, 200);
  const p3Id = join3.data.participantState.id;

  const ex1 = await apiJson(`/api/live-classes/${liveCls.id}/exit-attempt`, {
    method: 'POST',
    token: stu3Token,
    body: { type: 'exit_fullscreen' },
  });
  assert.equal(ex1.status, 200);
  assert.equal(ex1.data.attempt, 1);
  assert.equal(ex1.data.warningType, 'warning');
  assert.equal(ex1.data.locked, false);
  assert.equal(ex1.data.participantState.is_online, 1);

  const ex2 = await apiJson(`/api/live-classes/${liveCls.id}/exit-attempt`, {
    method: 'POST',
    token: stu3Token,
    body: { type: 'minimize' },
  });
  assert.equal(ex2.status, 200);
  assert.equal(ex2.data.attempt, 2);
  assert.equal(ex2.data.warningType, 'final_warning');
  assert.equal(ex2.data.locked, false);
  assert.equal(ex2.data.participantState.is_online, 1);

  const ex3 = await apiJson(`/api/live-classes/${liveCls.id}/exit-attempt`, { method: 'POST', token: stu3Token });
  assert.equal(ex3.status, 200);
  assert.equal(ex3.data.attempt, 3);
  assert.equal(ex3.data.warningType, 'locked');
  assert.equal(ex3.data.locked, true);

  // Direct rejoin must be blocked (403)
  const lockedJoin = await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stu3Token });
  assert.equal(lockedJoin.status, 403);

  // Student requests rejoin -> Staff rejects -> still blocked -> Student requests again -> Staff approves -> Student rejoins
  const rejReq1 = await apiJson(`/api/live-classes/${liveCls.id}/request-rejoin`, {
    method: 'POST',
    token: stu3Token,
    body: { reason: 'Connection dropped' },
  });
  assert.equal(rejReq1.status, 200);
  assert.equal(rejReq1.data.participantState.rejoin_status, 'pending');

  const rejDecide = await apiJson(`/api/live-classes/${liveCls.id}/rejoin-decision`, {
    method: 'POST',
    token: staffToken,
    body: { participantId: p3Id, decision: 'rejected' },
  });
  assert.equal(rejDecide.status, 200);
  assert.equal((await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stu3Token })).status, 403);

  await apiJson(`/api/live-classes/${liveCls.id}/request-rejoin`, {
    method: 'POST',
    token: stu3Token,
    body: { reason: 'Ready to rejoin' },
  });
  const appDecide = await apiJson(`/api/live-classes/${liveCls.id}/rejoin-decision`, {
    method: 'POST',
    token: staffToken,
    body: { participantId: p3Id, decision: 'approved' },
  });
  assert.equal(appDecide.status, 200);
  assert.equal(appDecide.data.participantState.rejoin_locked, 0);

  const rejoinOk = await apiJson(`/api/live-classes/${liveCls.id}/join`, { method: 'POST', token: stu3Token });
  assert.equal(rejoinOk.status, 200);

  await apiJson(`/api/live-classes/${liveCls.id}/end`, { method: 'POST', token: staffToken });

  const delLiveRes = await apiJson(`/api/live-classes/${liveCls.id}`, { method: 'DELETE', token: staffToken });
  assert.equal(delLiveRes.status, 200);

  // 3. Timetable conflict & Classroom duplicate booking prevention
  const subjects = (await apiJson('/api/department/subjects', { token: staffToken })).data.subjects;
  const classrooms = (await apiJson('/api/bookings/classrooms', { token: staffToken })).data.classrooms;

  const ttConflict = await apiJson('/api/timetable', {
    method: 'POST',
    token: staffToken,
    body: {
      semester: 3,
      section: 'A',
      dayOfWeek: 'Monday',
      periodNumber: 1,
      startTime: '09:00',
      endTime: '09:50',
      subjectId: subjects[0].id,
      classroomId: classrooms[0].id,
    },
  });
  assert.equal(ttConflict.status, 409);

  const uniqueDay = String(10 + (Date.now() % 18)).padStart(2, '0');
  const dateStr = `2027-02-${uniqueDay}`;
  const bk1 = await apiJson('/api/bookings', {
    method: 'POST',
    token: staffToken,
    body: {
      classroomId: classrooms[0].id,
      bookingDate: dateStr,
      startTime: '10:00',
      endTime: '11:00',
      purpose: 'Test Seminar',
    },
  });
  assert.equal(bk1.status, 201);

  const bk2 = await apiJson('/api/bookings', {
    method: 'POST',
    token: stuToken,
    body: {
      classroomId: classrooms[0].id,
      bookingDate: dateStr,
      startTime: '10:30',
      endTime: '11:30',
      purpose: 'Overlapping Request',
    },
  });
  assert.equal(bk2.status, 409);

  await apiJson(`/api/bookings/${bk1.data.booking.id}/status`, {
    method: 'PATCH',
    token: staffToken,
    body: { status: 'Cancelled', reviewNote: 'Test cleanup' },
  });

  // 4. Student personal PDF academic report download
  const pdfRes = await fetch(`${baseUrl}/api/academics/reports/my/pdf`, {
    headers: { Authorization: `Bearer ${stuToken}` },
  });
  assert.equal(pdfRes.status, 200);
  assert.match(pdfRes.headers.get('content-type'), /application\/pdf/);
  const buf = Buffer.from(await pdfRes.arrayBuffer());
  assert.ok(buf.slice(0, 4).toString() === '%PDF');

  // 5. Assignment create (optional file & description), edit, and delete
  const assignCreate = await apiJson('/api/assignments', {
    method: 'POST',
    token: staffToken,
    body: {
      year: 'Year 2',
      semester: 3,
      section: 'A',
      subjectId: subjects[0].id,
      title: 'Binary Trees Lab Sheet',
      deadline: '2027-03-15',
    },
  });
  assert.equal(assignCreate.status, 201);
  const createdAssign = assignCreate.data.assignment;
  assert.equal(createdAssign.year, 'Year 2');

  const assignEdit = await apiJson(`/api/assignments/${createdAssign.id}`, {
    method: 'PUT',
    token: staffToken,
    body: {
      year: 'Year 2',
      semester: 3,
      section: 'B',
      subjectId: subjects[0].id,
      title: 'AVL Trees Lab Sheet',
      deadline: '2027-03-20',
      status: 'published',
    },
  });
  assert.equal(assignEdit.status, 200);
  assert.equal(assignEdit.data.assignment.title, 'AVL Trees Lab Sheet');
  assert.equal(assignEdit.data.assignment.section, 'B');

  const assignDelete = await apiJson(`/api/assignments/${createdAssign.id}`, {
    method: 'DELETE',
    token: staffToken,
  });
  assert.equal(assignDelete.status, 200);

  // 6. Marks filter by year/semester/section + delete mark
  const marksList = await apiJson('/api/academics/marks?year=2&semester=3&section=A', { token: staffToken });
  assert.equal(marksList.status, 200);
  assert.ok(marksList.data.marks.length >= 1);

  const studentsList = await apiJson('/api/people/students', { token: staffToken });
  const stuTarget = studentsList.data.students.find((s) => s.register_no === 'AU2026006');
  if (stuTarget) {
    const saveMark = await apiJson('/api/academics/marks', {
      method: 'POST',
      token: staffToken,
      body: { studentId: stuTarget.id, subjectId: subjects[0].id, semester: 3, exam1Marks: 15, exam2Marks: 16 },
    });
    assert.equal(saveMark.status, 200);
    const createdMarks = await apiJson('/api/academics/marks?semester=3&section=B', { token: staffToken });
    const row = createdMarks.data.marks.find((m) => m.student_id === stuTarget.id && m.subject_id === subjects[0].id);
    assert.ok(row);
    const delMark = await apiJson(`/api/academics/marks/${row.id}`, { method: 'DELETE', token: staffToken });
    assert.equal(delMark.status, 200);
  }

  // 7. Student Excel Import (new student + update existing + serial DOB + "Sem 3" + "Batch B")
  const { buildExcelBuffer } = require('../utils/excelUtils');
  const testReg = `AU2026X${Date.now().toString().slice(-4)}`;
  const excelBuf = buildExcelBuffer([
    {
      'Register No': testReg,
      'Roll No': `ROLL${Date.now().toString().slice(-4)}`,
      Name: 'Excel Imported Student',
      Dept: 'CSE',
      Semester: 'Sem 3',
      Section: 'Batch B',
      DOB: 38851,
    },
    {
      'Register No': 'au2026001',
      'Roll No': 'CSE001',
      Name: 'Arjun Krishnan',
      Dept: 'CSE',
      Semester: 3,
      Section: 'A',
      DOB: '2006-05-14',
    },
  ]);

  const excelFd = new FormData();
  excelFd.append(
    'file',
    new Blob([excelBuf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    'students_import_test.xlsx'
  );
  const excelImportRes = await fetch(`${baseUrl}/api/people/students/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${staffToken}` },
    body: excelFd,
  });
  assert.equal(excelImportRes.status, 200);
  const importJson = await excelImportRes.json();
  assert.equal(importJson.imported, 1);
  assert.equal(importJson.updated, 1);
  assert.equal(importJson.errors.length, 0);

  const afterImport = await apiJson(`/api/people/students?search=${testReg}`, { token: staffToken });
  const importedStu = afterImport.data.students.find((s) => s.register_no === testReg);
  assert.ok(importedStu);
  assert.equal(importedStu.semester, 3);
  assert.equal(importedStu.section, 'B');
  assert.match(importedStu.dob, /^\d{4}-\d{2}-\d{2}$/);
  await apiJson(`/api/people/students/${importedStu.id}`, { method: 'DELETE', token: staffToken });
});
