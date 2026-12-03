const express = require('express');
const {
    createBooking,
    getBookingByReference,
    getBookingsByRoute
} = require('../controllers/bookingController');

const router = express.Router();

// POST /api/bookings - Create a new route booking and reserve seats atomically
router.post('/', createBooking);

// GET /api/bookings/route/:routeId - Retrieve bookings and live seat availability for a route
router.get('/route/:routeId', getBookingsByRoute);

// GET /api/bookings/:reference - Retrieve a booking by unique reference or ID
router.get('/:reference', getBookingByReference);

module.exports = router;
