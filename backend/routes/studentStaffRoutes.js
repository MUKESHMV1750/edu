const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/studentStaffController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader } = require('../middleware/uploadMiddleware');

const excelUpload = createUploader('excel', 10);

// Students
router.get('/students', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.listStudents);
router.get('/students/export', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.exportStudentsExcel);
router.post('/students/import', authenticateToken, authorizeRoles('staff', 'admin'), excelUpload.single('file'), ctrl.importStudentsExcel);
router.get('/students/:id', authenticateToken, ctrl.getStudentDetail);
router.post('/students', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.createStudent);
router.put('/students/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.updateStudent);
router.delete('/students/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteStudent);
router.post('/students/:id/reset-password', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.resetStudentPassword);

// Staff
router.get('/staff', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.listStaff);
router.post('/staff', authenticateToken, authorizeRoles('admin'), ctrl.createStaff);
router.put('/staff/:id', authenticateToken, authorizeRoles('admin'), ctrl.updateStaff);
router.delete('/staff/:id', authenticateToken, authorizeRoles('admin'), ctrl.deleteStaff);

module.exports = router;
