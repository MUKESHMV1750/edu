const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/extrasAdminController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader, createPortalLogoUploader } = require('../middleware/uploadMiddleware');

const matUpload = createUploader('materials', 30);
const portalLogoUpload = createPortalLogoUploader('portal-logos', 5);

// Study Materials
router.get('/materials', authenticateToken, ctrl.listStudyMaterials);
router.post('/materials', authenticateToken, authorizeRoles('staff', 'admin'), matUpload.single('file'), ctrl.createStudyMaterial);
router.delete('/materials/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteStudyMaterial);

// Notifications & Announcements
router.get('/notifications', authenticateToken, ctrl.listNotifications);
router.post('/notifications', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.createNotification);
router.post('/notifications/read-all', authenticateToken, ctrl.markAllNotificationsRead);
router.post('/notifications/:id/read', authenticateToken, ctrl.markNotificationRead);
router.delete('/notifications/clear', authenticateToken, ctrl.clearNotifications);
router.delete('/notifications/:id', authenticateToken, ctrl.dismissNotification);

// Feedback & Requests
router.get('/feedback', authenticateToken, ctrl.listFeedback);
router.post('/feedback', authenticateToken, authorizeRoles('student'), ctrl.createFeedback);
router.patch('/feedback/:id/respond', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.respondFeedback);

// Department Events
router.get('/events', authenticateToken, ctrl.listEvents);
router.post('/events', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.createEvent);
router.delete('/events/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteEvent);

// Academic Structure & Admin Management
router.get('/departments', authenticateToken, ctrl.listDepartments);
router.post('/departments', authenticateToken, authorizeRoles('admin'), ctrl.saveDepartment);
router.delete('/departments/:id', authenticateToken, authorizeRoles('admin'), ctrl.deleteDepartment);

router.get('/semesters', authenticateToken, ctrl.listSemesters);
router.post('/semesters', authenticateToken, authorizeRoles('admin'), ctrl.saveSemester);
router.delete('/semesters/:id', authenticateToken, authorizeRoles('admin'), ctrl.deleteSemester);

router.get('/subjects', authenticateToken, ctrl.listSubjects);
router.post('/subjects', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.saveSubject);
router.delete('/subjects/:id', authenticateToken, authorizeRoles('admin'), ctrl.deleteSubject);

router.post('/classrooms', authenticateToken, authorizeRoles('admin'), ctrl.saveClassroom);

router.get('/users', authenticateToken, authorizeRoles('admin'), ctrl.listUsers);
router.patch('/users/:id/toggle', authenticateToken, authorizeRoles('admin'), ctrl.toggleUserActive);

router.get('/settings', authenticateToken, ctrl.getSystemSettings);
router.put('/settings', authenticateToken, authorizeRoles('admin'), ctrl.updateSystemSettings);
router.get('/student-logout-timing', authenticateToken, ctrl.getStudentLogoutTiming);
router.put('/student-logout-timing', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.updateStudentLogoutTiming);

// Students' Portal Cards (view for all authenticated users; add/edit/delete/reorder strictly admin-only)
router.get('/students-portal', authenticateToken, ctrl.listStudentPortalCards);
router.post('/students-portal', authenticateToken, authorizeRoles('admin'), portalLogoUpload.single('logo'), ctrl.createStudentPortalCard);
router.put('/students-portal/reorder', authenticateToken, authorizeRoles('admin'), ctrl.reorderStudentPortalCards);
router.put('/students-portal/:id', authenticateToken, authorizeRoles('admin'), portalLogoUpload.single('logo'), ctrl.updateStudentPortalCard);
router.delete('/students-portal/:id', authenticateToken, authorizeRoles('admin'), ctrl.deleteStudentPortalCard);

router.get('/audit-logs', authenticateToken, authorizeRoles('admin'), ctrl.listAuditLogs);
router.get('/analytics', authenticateToken, ctrl.getDashboardAnalytics);

module.exports = router;
