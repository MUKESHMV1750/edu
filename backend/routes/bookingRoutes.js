const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/bookingController');
const { authenticateToken } = require('../middleware/authMiddleware');
const { authorizeRoles } = require('../middleware/roleMiddleware');

router.get('/classrooms', authenticateToken, ctrl.listClassrooms);
router.get('/', authenticateToken, ctrl.listBookings);
router.post('/', authenticateToken, ctrl.createBooking);
router.patch('/:id/status', authenticateToken, ctrl.updateBookingStatus);
router.post('/bulk-delete', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.bulkDeleteBookings);
router.delete('/:id', authenticateToken, authorizeRoles('staff', 'admin'), ctrl.deleteBooking);

module.exports = router;
