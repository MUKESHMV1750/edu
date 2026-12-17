const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/marksReportController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader } = require('../middleware/uploadMiddleware');

const excelUpload = createUploader('excel', 10);

// Internal Marks
router.get('/marks', authenticateToken, ctrl.listMarks);
router.post('/marks', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.upsertMark);
router.delete('/marks/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteMark);
router.post('/marks/publish', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.publishMarks);
router.get('/marks/corrections', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getMarksCorrectionHistory);
router.post('/marks/import', authenticateToken, authorizeRoles('staff', 'admin'), excelUpload.single('file'), ctrl.importMarksExcel);
router.get('/marks/export', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.exportMarksExcel);

// Academic Reports & PDF
router.get('/reports/semester', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getSemesterReportSummary);
router.get('/reports/my', authenticateToken, authorizeRoles('student'), ctrl.getAcademicReportData);
router.get('/reports/my/pdf', authenticateToken, authorizeRoles('student'), ctrl.downloadAcademicReportPDF);
router.get('/reports/student/:studentId', authenticateToken, ctrl.getAcademicReportData);
router.get('/reports/student/:studentId/pdf', authenticateToken, ctrl.downloadAcademicReportPDF);

module.exports = router;
