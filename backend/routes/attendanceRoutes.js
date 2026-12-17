const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/attendanceController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader } = require('../middleware/uploadMiddleware');

const excelUpload = createUploader('excel', 10);

router.post('/sessions', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.createAttendanceSession);
router.get('/sessions', authenticateToken, ctrl.listAttendanceSessions);
router.get('/lookup-pin', authenticateToken, authorizeRoles('student'), ctrl.lookupSessionByPin);
router.post('/sessions/:id/close', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.closeAttendanceSession);
router.delete('/sessions/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteAttendanceSession);
router.get('/sessions/:sessionId/records', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getSessionRecords);

router.post('/mark', authenticateToken, authorizeRoles('student'), ctrl.markAttendance);
router.get('/my', authenticateToken, authorizeRoles('student'), ctrl.getMyAttendance);

router.get('/dashboard', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getAttendanceDashboard);
router.post('/correct', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.correctAttendance);
router.get('/corrections', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getCorrectionHistory);
router.get('/export', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.exportAttendanceExcel);
router.post('/import', authenticateToken, authorizeRoles('staff', 'admin'), excelUpload.single('file'), ctrl.importAttendanceExcel);

module.exports = router;
