const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const dotenv = require('dotenv');

// Route controllers import karanna
const routeRoutes = require('./routes/routeRoutes');
const authRoutes = require('./routes/authRoutes');
const dataFixRoutes = require('./routes/dataFixRoutes');
const bookingRoutes = require('./routes/bookingRoutes');

// Environment variables load karanna
dotenv.config();

// Express app ekak create karanna
const app = express();

// Middleware setup karanna
app.use(helmet()); // Security headers add karanna

// CORS configuration - allow all origins for development
app.use(cors({
    origin: true, // Allow all origins
    credentials: true, // Allow credentials
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'], // Allowed HTTP methods
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'] // Allowed headers
}));

app.use(morgan('combined')); // Request logging karanna
app.use(express.json({ limit: '10mb' })); // JSON body parse karanna
app.use(express.urlencoded({ extended: true })); // URL encoded body parse karanna

// MongoDB connection establish karanna
const connectDB = async () => {
    try {
        // MongoDB connect karanna
        const conn = await mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/student_transport');
        
        console.log(`MongoDB Connected: ${conn.connection.host}`); // Connection success log
    } catch (error) {
        console.error('Database connection error:', error.message); // Error log
        console.log('Server will continue running without database connection'); // Graceful handling
        // Don't exit process - continue without database
    }
};

// Database connection call karanna (non-blocking)
connectDB();

// API routes setup karanna
app.use('/api/routes', routeRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/data-fix', dataFixRoutes);
app.use('/api/bookings', bookingRoutes);

// Root route - API info
app.get('/', (req, res) => {
    res.status(200).json({
        success: true,
        message: 'Student Transport System API',
        version: '1.0.0',
        endpoints: {
            routes: '/api/routes',
            bookings: '/api/bookings',
            auth: '/api/auth',
            dataFix: '/api/data-fix',
            health: '/health',
            docs: 'API documentation available at /api/routes'
        },
        timestamp: new Date().toISOString()
    });
});

// Health check endpoint - server workingda kiyla check karanna
app.get('/health', (req, res) => {
    res.status(200).json({
        status: 'OK',
        message: 'Student Transport System API is running',
        timestamp: new Date().toISOString()
    });
});

// 404 error handler - undefined routes walata
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: `Route ${req.originalUrl} not found`
    });
});

// Global error handler - all errors handle karanna
app.use((error, req, res, next) => {
    console.error('Error:', error); // Error console eka log karanna
    
    // Mongoose validation error handle karanna
    if (error.name === 'ValidationError') {
        const errors = Object.values(error.errors).map(err => err.message);
        return res.status(400).json({
            success: false,
            message: 'Validation Error',
            errors: errors
        });
    }
    
    // Mongoose duplicate key error handle karanna
    if (error.code === 11000) {
        const field = Object.keys(error.keyValue)[0];
        return res.status(400).json({
            success: false,
            message: `${field} already exists`
        });
    }
    
    // Cast error handle karanna (invalid ObjectId)
    if (error.name === 'CastError') {
        return res.status(400).json({
            success: false,
            message: 'Invalid ID format'
        });
    }
    
    // Default error response
    res.status(error.statusCode || 500).json({
        success: false,
        message: error.message || 'Internal Server Error'
    });
});

// Server start karanna
const PORT = process.env.PORT || 5000;
if (require.main === module) {
    app.listen(PORT, () => {
        console.log(`Server running on port ${PORT}`); // Server start log
    });
}

// Graceful shutdown handle karanna
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    mongoose.connection.close(() => {
        console.log('MongoDB connection closed');
        process.exit(0);
    });
});

module.exports = app;
