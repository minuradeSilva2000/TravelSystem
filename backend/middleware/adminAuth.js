const crypto = require('crypto');
const mongoose = require('mongoose');
const { AppError, catchAsync } = require('./errorHandler');

const TOKEN_SECRET =
    process.env.ADMIN_AUTH_SECRET || 'student-transport-datafix-hmac-secret-key';
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours
const DEFAULT_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'admin@gmail.com').toLowerCase();
const DEFAULT_ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '123456';

function toBase64Url(input) {
    return Buffer.from(input)
        .toString('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');
}

function fromBase64Url(input) {
    const padded = input.replace(/-/g, '+').replace(/_/g, '/');
    const padLength = (4 - (padded.length % 4)) % 4;
    return Buffer.from(padded + '='.repeat(padLength), 'base64').toString('utf8');
}

function signAdminToken(adminPayload) {
    const payload = {
        adminId: String(adminPayload.adminId || ''),
        name: adminPayload.name || 'Administrator',
        email: String(adminPayload.email || '').toLowerCase(),
        role: adminPayload.role || 'admin',
        adminType: adminPayload.adminType || 'general',
        iat: Date.now(),
        exp: Date.now() + TOKEN_TTL_MS
    };

    const encodedPayload = toBase64Url(JSON.stringify(payload));
    const signature = crypto
        .createHmac('sha256', TOKEN_SECRET)
        .update(encodedPayload)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    return `${encodedPayload}.${signature}`;
}

function verifyAdminToken(token) {
    if (!token || typeof token !== 'string' || !token.includes('.')) {
        return null;
    }

    const parts = token.split('.');
    if (parts.length !== 2) return null;

    const [encodedPayload, providedSig] = parts;
    const expectedSig = crypto
        .createHmac('sha256', TOKEN_SECRET)
        .update(encodedPayload)
        .digest('base64')
        .replace(/=/g, '')
        .replace(/\+/g, '-')
        .replace(/\//g, '_');

    const providedBuf = Buffer.from(providedSig);
    const expectedBuf = Buffer.from(expectedSig);
    if (
        providedBuf.length !== expectedBuf.length ||
        !crypto.timingSafeEqual(providedBuf, expectedBuf)
    ) {
        return null;
    }

    try {
        const payload = JSON.parse(fromBase64Url(encodedPayload));
        if (!payload || !payload.exp || Date.now() > payload.exp) {
            return null;
        }
        return payload;
    } catch {
        return null;
    }
}

/**
 * Look up an administrator user in the existing MongoDB `users` collection.
 */
async function findAdminUserByEmail(email) {
    if (mongoose.connection.readyState !== 1) return null;
    try {
        const user = await mongoose.connection.db
            .collection('users')
            .findOne(
                { email: String(email).trim().toLowerCase() },
                { projection: { password: 0 } }
            );
        return user || null;
    } catch {
        return null;
    }
}

/**
 * POST /api/auth/admin-login
 * Authenticates an authorized administrator and returns a signed session token.
 */
const adminLogin = catchAsync(async (req, res, next) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
        return next(new AppError('Email and password are required', 400));
    }

    const dbUser = await findAdminUserByEmail(email);

    // Check authorization: must be an admin in the users collection or default admin
    const isKnownAdmin =
        (dbUser && dbUser.role === 'admin') || email === DEFAULT_ADMIN_EMAIL;

    if (!isKnownAdmin || password !== DEFAULT_ADMIN_PASSWORD) {
        return next(new AppError('Invalid administrator email or password', 401));
    }

    const adminInfo = {
        adminId: dbUser?._id ? String(dbUser._id) : 'default-admin',
        name: dbUser?.name || 'System Administrator',
        email,
        role: 'admin',
        adminType: dbUser?.adminType || 'general'
    };

    const token = signAdminToken(adminInfo);

    res.status(200).json({
        success: true,
        message: 'Administrator authenticated successfully',
        data: {
            token,
            admin: adminInfo
        }
    });
});

/**
 * Middleware enforcing verified administrator authorization on protected endpoints.
 */
const requireAdmin = catchAsync(async (req, res, next) => {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

    if (!token) {
        return next(
            new AppError('Administrator authentication required. Please sign in as an admin.', 401)
        );
    }

    const decoded = verifyAdminToken(token);
    if (!decoded) {
        return next(
            new AppError('Invalid or expired administrator session. Please sign in again.', 401)
        );
    }

    if (decoded.role !== 'admin') {
        return next(
            new AppError('Access denied. Administrator privileges are required for Data Fix.', 403)
        );
    }

    // Re-verify against database if connected and user record exists
    const dbUser = await findAdminUserByEmail(decoded.email);
    if (dbUser && dbUser.role !== 'admin') {
        return next(
            new AppError('Access denied. This account no longer holds administrator privileges.', 403)
        );
    }

    req.admin = {
        adminId: dbUser?._id ? String(dbUser._id) : decoded.adminId,
        name: dbUser?.name || decoded.name,
        email: decoded.email,
        role: 'admin',
        adminType: dbUser?.adminType || decoded.adminType || 'general'
    };

    next();
});

/**
 * GET /api/auth/me
 */
const getCurrentAdmin = (req, res) => {
    res.status(200).json({
        success: true,
        data: {
            admin: req.admin
        }
    });
};

module.exports = {
    signAdminToken,
    verifyAdminToken,
    adminLogin,
    requireAdmin,
    getCurrentAdmin
};
