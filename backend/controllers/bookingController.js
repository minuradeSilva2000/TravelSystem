const crypto = require('crypto');
const mongoose = require('mongoose');
const Route = require('../models/Route');
const Booking = require('../models/Booking');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const { normalizePriceValue } = require('../utils/routeValidator');

const DEFAULT_TOTAL_SEATS = 40;
const MAX_PASSENGERS_PER_BOOKING = 10;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d][\d\s-]{7,18}$/;
const SEAT_LABEL_REGEX = /^S(0[1-9]|[1-9][0-9]|100)$/;

function buildAllSeatLabels(totalSeats = DEFAULT_TOTAL_SEATS) {
    const labels = [];
    for (let i = 1; i <= totalSeats; i++) {
        labels.push(`S${String(i).padStart(2, '0')}`);
    }
    return labels;
}

function getLocalTodayISO() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function ensureDbConnected() {
    if (mongoose.connection.readyState !== 1) {
        throw new AppError(
            'Database is temporarily unavailable. Please ensure MongoDB is running.',
            503
        );
    }
}

function generateBookingReference() {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
    const randomPart = crypto.randomBytes(3).toString('hex').toUpperCase();
    return `BK-${datePart}-${randomPart}`;
}

function validateBookingPayload(body = {}) {
    const errors = [];

    const routeId = String(body.routeId || '').trim();
    const passengerName = String(body.passengerName || '').trim().replace(/\s+/g, ' ');
    const email = String(body.email || '').trim().toLowerCase();
    const contactNumber = String(body.contactNumber || '').trim();
    const numberOfPassengers = Number(body.numberOfPassengers);
    const specialRequests = String(body.specialRequests || '').trim();
    const rawTravelDate = body.travelDate || body.departureDate || '';
    const rawSeats = Array.isArray(body.selectedSeats) ? body.selectedSeats : [];

    if (!routeId || !mongoose.Types.ObjectId.isValid(routeId)) {
        errors.push({ field: 'routeId', message: 'A valid route must be selected' });
    }

    if (!passengerName) {
        errors.push({ field: 'passengerName', message: 'Passenger full name is required' });
    } else if (passengerName.length < 2) {
        errors.push({
            field: 'passengerName',
            message: 'Passenger full name must be at least 2 characters'
        });
    } else if (passengerName.length > 100) {
        errors.push({
            field: 'passengerName',
            message: 'Passenger full name cannot exceed 100 characters'
        });
    }

    if (!email) {
        errors.push({ field: 'email', message: 'Email address is required' });
    } else if (!EMAIL_REGEX.test(email)) {
        errors.push({ field: 'email', message: 'Please enter a valid email address' });
    }

    if (!contactNumber) {
        errors.push({ field: 'contactNumber', message: 'Contact number is required' });
    } else if (!PHONE_REGEX.test(contactNumber)) {
        errors.push({
            field: 'contactNumber',
            message: 'Please enter a valid contact number (e.g., 0771234567 or +94 77 123 4567)'
        });
    }

    if (
        !Number.isInteger(numberOfPassengers) ||
        numberOfPassengers < 1 ||
        numberOfPassengers > MAX_PASSENGERS_PER_BOOKING
    ) {
        errors.push({
            field: 'numberOfPassengers',
            message: `Number of passengers must be a whole number between 1 and ${MAX_PASSENGERS_PER_BOOKING}`
        });
    }

    // Optional travelDate validation (if provided, must be a valid non-past date)
    let parsedTravelDate = null;
    if (rawTravelDate) {
        const d = new Date(rawTravelDate);
        if (Number.isNaN(d.getTime())) {
            errors.push({ field: 'travelDate', message: 'Please select a valid departure date' });
        } else {
            const dateStr = String(rawTravelDate).includes('T')
                ? d.toISOString().split('T')[0]
                : String(rawTravelDate).trim();
            if (dateStr < getLocalTodayISO()) {
                errors.push({
                    field: 'travelDate',
                    message: 'Departure date cannot be in the past'
                });
            } else {
                parsedTravelDate = d;
            }
        }
    }

    // Optional selectedSeats validation
    const normalizedSeats = Array.from(
        new Set(rawSeats.map((s) => String(s || '').trim().toUpperCase()).filter(Boolean))
    );
    if (normalizedSeats.length > 0) {
        const invalidSeat = normalizedSeats.find((s) => !SEAT_LABEL_REGEX.test(s));
        if (invalidSeat) {
            errors.push({
                field: 'selectedSeats',
                message: `Invalid seat label "${invalidSeat}"`
            });
        } else if (
            Number.isInteger(numberOfPassengers) &&
            normalizedSeats.length !== numberOfPassengers
        ) {
            errors.push({
                field: 'selectedSeats',
                message: `Please select exactly ${numberOfPassengers} seat${
                    numberOfPassengers === 1 ? '' : 's'
                } on the seat map`
            });
        }
    }

    if (specialRequests.length > 500) {
        errors.push({
            field: 'specialRequests',
            message: 'Special requests cannot exceed 500 characters'
        });
    }

    return {
        valid: errors.length === 0,
        errors,
        sanitized: {
            routeId,
            passengerName,
            email,
            contactNumber,
            numberOfPassengers,
            travelDate: parsedTravelDate,
            selectedSeats: normalizedSeats,
            specialRequests
        }
    };
}

/**
 * POST /api/bookings
 * Create a new route booking with atomic seat reservation to prevent overbooking.
 */
const createBooking = catchAsync(async (req, res, next) => {
    ensureDbConnected();

    const validation = validateBookingPayload(req.body);
    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: validation.errors[0].message,
            errors: validation.errors
        });
    }

    const {
        routeId,
        passengerName,
        email,
        contactNumber,
        numberOfPassengers,
        travelDate,
        selectedSeats,
        specialRequests
    } = validation.sanitized;

    const existingRoute = await Route.findById(routeId).lean();
    if (!existingRoute) {
        return next(new AppError('Selected route was not found', 404));
    }

    if (String(existingRoute.status || '').toLowerCase() === 'cancelled') {
        return res.status(400).json({
            success: false,
            message: `Route ${existingRoute.busId} is currently cancelled and cannot be booked.`
        });
    }

    const routeCapacity =
        typeof existingRoute.totalSeats === 'number'
            ? existingRoute.totalSeats
            : DEFAULT_TOTAL_SEATS;
    const validSeatLabels = new Set(buildAllSeatLabels(routeCapacity));

    // Check currently booked seat numbers for this route
    const existingRouteBookings = await Booking.find(
        { routeId: existingRoute._id, status: 'Confirmed' },
        { selectedSeats: 1 }
    ).lean();
    const takenSeatSet = new Set(
        existingRouteBookings.flatMap((b) => (Array.isArray(b.selectedSeats) ? b.selectedSeats : []))
    );

    let finalSelectedSeats = selectedSeats;
    if (finalSelectedSeats.length > 0) {
        const outOfRange = finalSelectedSeats.find((s) => !validSeatLabels.has(s));
        if (outOfRange) {
            return res.status(400).json({
                success: false,
                message: `Seat ${outOfRange} does not exist on this ${routeCapacity}-seat bus.`,
                errors: [{ field: 'selectedSeats', message: `Invalid seat ${outOfRange}` }]
            });
        }

        const alreadyTaken = finalSelectedSeats.filter((s) => takenSeatSet.has(s));
        if (alreadyTaken.length > 0) {
            const bookedCount =
                typeof existingRoute.bookedSeats === 'number' ? existingRoute.bookedSeats : 0;
            return res.status(409).json({
                success: false,
                message: `Seat${alreadyTaken.length === 1 ? '' : 's'} ${alreadyTaken.join(', ')} already booked. Please choose different seats.`,
                errors: [
                    {
                        field: 'selectedSeats',
                        message: `Seat(s) ${alreadyTaken.join(', ')} are no longer available`
                    }
                ],
                data: {
                    availableSeats: Math.max(0, routeCapacity - bookedCount),
                    bookedSeatNumbers: Array.from(takenSeatSet)
                }
            });
        }
    } else {
        // Auto-assign the next available seat numbers when passenger didn't pick specific seats
        finalSelectedSeats = buildAllSeatLabels(routeCapacity)
            .filter((s) => !takenSeatSet.has(s))
            .slice(0, numberOfPassengers);
    }

    // Atomically check seat availability & reserve seats to prevent overbooking
    const updatedRoute = await Route.findOneAndUpdate(
        {
            _id: existingRoute._id,
            status: { $ne: 'Cancelled' },
            $expr: {
                $gte: [
                    {
                        $subtract: [
                            { $ifNull: ['$totalSeats', DEFAULT_TOTAL_SEATS] },
                            { $ifNull: ['$bookedSeats', 0] }
                        ]
                    },
                    numberOfPassengers
                ]
            }
        },
        [
            {
                $set: {
                    totalSeats: { $ifNull: ['$totalSeats', DEFAULT_TOTAL_SEATS] },
                    bookedSeats: {
                        $add: [{ $ifNull: ['$bookedSeats', 0] }, numberOfPassengers]
                    }
                }
            }
        ],
        { new: true }
    ).lean();

    if (!updatedRoute) {
        const latestRoute = await Route.findById(routeId).lean();
        const total =
            typeof latestRoute?.totalSeats === 'number'
                ? latestRoute.totalSeats
                : DEFAULT_TOTAL_SEATS;
        const booked =
            typeof latestRoute?.bookedSeats === 'number' ? latestRoute.bookedSeats : 0;
        const remaining = Math.max(0, total - booked);

        return res.status(409).json({
            success: false,
            message:
                remaining === 0
                    ? 'Sorry, this route is fully booked (0 seats available).'
                    : `Only ${remaining} seat${remaining === 1 ? '' : 's'} available for this route. Please reduce the number of passengers.`,
            errors: [
                {
                    field: 'numberOfPassengers',
                    message:
                        remaining === 0
                            ? 'No seats remaining on this bus'
                            : `Maximum ${remaining} seat${remaining === 1 ? '' : 's'} available`
                }
            ],
            data: { availableSeats: remaining }
        });
    }

    const pricePerSeat = normalizePriceValue(updatedRoute.price) ?? 0;
    const totalPrice = Math.round(pricePerSeat * numberOfPassengers * 100) / 100;

    // Generate unique booking reference & persist booking (with rollback on error)
    let bookingDoc = null;
    try {
        let bookingReference = generateBookingReference();
        for (let attempt = 0; attempt < 3; attempt++) {
            const exists = await Booking.exists({ bookingReference });
            if (!exists) break;
            bookingReference = generateBookingReference();
        }

        bookingDoc = await Booking.create({
            bookingReference,
            routeId: updatedRoute._id,
            busId: updatedRoute.busId,
            routeName: updatedRoute.routeName,
            departureLocation: updatedRoute.departureLocation,
            arrivalLocation: updatedRoute.arrivalLocation,
            departureDate: travelDate || updatedRoute.departureDate || new Date(),
            departureTime: updatedRoute.departureTime,
            arrivalTime: updatedRoute.arrivalTime || '',
            busType: updatedRoute.busType || 'AC',
            passengerName,
            email,
            contactNumber,
            numberOfPassengers,
            selectedSeats: finalSelectedSeats,
            specialRequests,
            pricePerSeat,
            totalPrice,
            status: 'Confirmed'
        });
    } catch (error) {
        // Roll back reserved seats so inventory never drifts
        await Route.updateOne(
            { _id: updatedRoute._id },
            { $inc: { bookedSeats: -numberOfPassengers } }
        );
        throw error;
    }

    const totalSeats = updatedRoute.totalSeats ?? DEFAULT_TOTAL_SEATS;
    const bookedSeats = updatedRoute.bookedSeats ?? numberOfPassengers;
    const availableSeats = Math.max(0, totalSeats - bookedSeats);
    const updatedBookedSeatNumbers = Array.from(new Set([...takenSeatSet, ...finalSelectedSeats]));

    res.status(201).json({
        success: true,
        message: `Booking confirmed! Reference: ${bookingDoc.bookingReference}`,
        data: {
            booking: bookingDoc.toObject(),
            route: {
                _id: String(updatedRoute._id),
                busId: updatedRoute.busId,
                routeName: updatedRoute.routeName,
                totalSeats,
                bookedSeats,
                availableSeats,
                bookedSeatNumbers: updatedBookedSeatNumbers
            }
        }
    });
});

/**
 * GET /api/bookings/:reference
 * Look up a confirmed booking by bookingReference or _id.
 */
const getBookingByReference = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const { reference } = req.params;

    const query = mongoose.Types.ObjectId.isValid(reference)
        ? { $or: [{ _id: reference }, { bookingReference: String(reference).toUpperCase() }] }
        : { bookingReference: String(reference).trim().toUpperCase() };

    const booking = await Booking.findOne(query).lean();
    if (!booking) {
        return next(new AppError('Booking not found', 404));
    }

    res.status(200).json({
        success: true,
        data: { booking }
    });
});

/**
 * GET /api/bookings/route/:routeId
 * Retrieve bookings and live seat counts for a specific route.
 */
const getBookingsByRoute = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const { routeId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(routeId)) {
        return next(new AppError('Invalid route ID', 400));
    }

    const [route, bookings] = await Promise.all([
        Route.findById(routeId).lean(),
        Booking.find({ routeId, status: 'Confirmed' }).sort({ createdAt: -1 }).lean()
    ]);

    if (!route) {
        return next(new AppError('Route not found', 404));
    }

    const totalSeats = typeof route.totalSeats === 'number' ? route.totalSeats : DEFAULT_TOTAL_SEATS;
    const bookedSeats = typeof route.bookedSeats === 'number' ? route.bookedSeats : 0;
    const bookedSeatNumbers = Array.from(
        new Set(bookings.flatMap((b) => (Array.isArray(b.selectedSeats) ? b.selectedSeats : [])))
    );

    res.status(200).json({
        success: true,
        data: {
            routeId: String(route._id),
            busId: route.busId,
            totalSeats,
            bookedSeats,
            availableSeats: Math.max(0, totalSeats - bookedSeats),
            bookedSeatNumbers,
            totalBookings: bookings.length,
            bookings
        }
    });
});

module.exports = {
    createBooking,
    getBookingByReference,
    getBookingsByRoute
};
