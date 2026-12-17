const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/liveClassController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');
const { createUploader } = require('../middleware/uploadMiddleware');

const pptUpload = createUploader('presentations', 40);

router.get('/', authenticateToken, ctrl.listLiveClasses);
router.get('/activity', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getLiveClassActivityFeed);
router.post('/', authenticateToken, authorizeRoles('staff', 'admin'), pptUpload.single('file'), ctrl.createLiveClass);
router.post('/:id/start', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.startLiveClass);
router.post('/:id/end', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.endLiveClass);
router.delete('/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteLiveClass);
router.post('/:id/slide', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.changeSlide);
router.post('/:id/join', authenticateToken, ctrl.joinOrResumeLiveClass);
router.post('/:id/join-decision', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.reviewJoinRequest);
router.post('/:id/state', authenticateToken, ctrl.updateParticipantState);
router.post('/:id/exit-attempt', authenticateToken, authorizeRoles('student'), ctrl.recordExitAttempt);
router.post('/:id/request-rejoin', authenticateToken, authorizeRoles('student'), ctrl.requestRejoinLiveClass);
router.post('/:id/rejoin-decision', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.reviewRejoinRequest);
router.post('/:id/request-exit', authenticateToken, authorizeRoles('student'), ctrl.requestExitLiveClass);
router.post('/:id/exit-decision', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.reviewExitRequest);
router.get('/:id/participants', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.getLiveClassParticipants);

module.exports = router;
