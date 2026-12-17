const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/timetableController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createImageUploader } = require('../middleware/uploadMiddleware');

const timetableImageUpload = createImageUploader('timetable', 10);

router.get('/', authenticateToken, ctrl.getTimetable);
router.post('/', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.saveTimetableSlot);
router.delete('/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteTimetableSlot);
router.post('/publish', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.publishTimetable);

// Timetable Image Upload & Retrieval
router.get('/images', authenticateToken, ctrl.getTimetableImages);
router.post('/images', authenticateToken, authorizeRoles('staff', 'admin'), timetableImageUpload.single('file'), ctrl.uploadTimetableImage);
router.delete('/images/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteTimetableImage);

module.exports = router;
