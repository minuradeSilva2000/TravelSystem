const mongoose = require('mongoose');

const bookingSchema = new mongoose.Schema(
    {
        bookingReference: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            uppercase: true
        },
        routeId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Route',
            required: [true, 'Route reference is required'],
            index: true
        },
        busId: {
            type: String,
            required: true,
            trim: true,
            uppercase: true
        },
        routeName: {
            type: String,
            required: true,
            trim: true
        },
        departureLocation: {
            type: String,
            required: true,
            trim: true
        },
        arrivalLocation: {
            type: String,
            required: true,
            trim: true
        },
        departureDate: {
            type: Date,
            required: true
        },
        departureTime: {
            type: String,
            required: true,
            trim: true
        },
        arrivalTime: {
            type: String,
            trim: true,
            default: ''
        },
        busType: {
            type: String,
            trim: true,
            default: 'AC'
        },
        passengerName: {
            type: String,
            required: [true, 'Passenger full name is required'],
            trim: true,
            minlength: [2, 'Passenger full name must be at least 2 characters'],
            maxlength: [100, 'Passenger full name cannot exceed 100 characters']
        },
        email: {
            type: String,
            required: [true, 'Email address is required'],
            trim: true,
            lowercase: true,
            match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Please enter a valid email address']
        },
        contactNumber: {
            type: String,
            required: [true, 'Contact number is required'],
            trim: true,
            match: [/^[+\d][\d\s-]{7,18}$/, 'Please enter a valid contact number']
        },
        numberOfPassengers: {
            type: Number,
            required: [true, 'Number of passengers is required'],
            min: [1, 'At least 1 passenger is required'],
            max: [20, 'Maximum 20 passengers per booking']
        },
        selectedSeats: {
            type: [String],
            default: []
        },
        specialRequests: {
            type: String,
            trim: true,
            maxlength: [500, 'Special requests cannot exceed 500 characters'],
            default: ''
        },
        pricePerSeat: {
            type: Number,
            required: true,
            min: [0, 'Price per seat cannot be negative']
        },
        totalPrice: {
            type: Number,
            required: true,
            min: [0, 'Total price cannot be negative']
        },
        status: {
            type: String,
            enum: ['Confirmed', 'Cancelled'],
            default: 'Confirmed'
        }
    },
    {
        timestamps: true,
        collection: 'bookings' // Reuse the existing MongoDB bookings collection
    }
);

bookingSchema.index({ routeId: 1, createdAt: -1 });
bookingSchema.index({ email: 1, createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
