const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/assignmentController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader } = require('../middleware/uploadMiddleware');

const assignUpload = createUploader('assignments', 25);
const submitUpload = createUploader('submissions', 25);

router.get('/', authenticateToken, ctrl.listAssignments);
router.post('/', authenticateToken, authorizeRoles('staff', 'admin'), assignUpload.single('file'), ctrl.createAssignment);
router.put('/:id', authenticateToken, authorizeRoles('staff', 'admin'), assignUpload.single('file'), ctrl.updateAssignment);
router.delete('/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteAssignment);
router.patch('/:id/status', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.updateAssignmentStatus);
router.post('/:id/submit', authenticateToken, authorizeRoles('student'), submitUpload.single('file'), ctrl.submitAssignment);
router.get('/:id/submissions', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getAssignmentSubmissions);
router.patch('/submissions/:submissionId/review', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.reviewSubmission);

module.exports = router;
