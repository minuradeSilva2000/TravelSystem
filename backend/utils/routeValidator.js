const ALLOWED_STATUSES = ['Certified', 'Pending', 'Cancelled'];
const ALLOWED_BUS_TYPES = ['AC', 'Non-AC', 'Luxury', 'Normal'];
const TIME_REGEX = /^([01]?[0-9]|2[0-3]):[0-5][0-9]$/;
const STRICT_TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const BUS_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,19}$/;

const TRACKED_ROUTE_FIELDS = [
    'busId',
    'routeName',
    'busType',
    'status',
    'departureLocation',
    'arrivalLocation',
    'departureTime',
    'arrivalTime',
    'departureDate',
    'price',
    'busImageUrl'
];

/**
 * Safely convert Mongoose Decimal128 / numeric value to a JS number.
 */
function normalizePriceValue(price) {
    if (price === null || price === undefined || price === '') {
        return null;
    }
    if (typeof price === 'object') {
        if (price.$numberDecimal !== undefined) {
            const parsed = Number(price.$numberDecimal);
            return Number.isNaN(parsed) ? null : parsed;
        }
        if (typeof price.toString === 'function') {
            const parsed = Number(price.toString());
            return Number.isNaN(parsed) ? null : parsed;
        }
    }
    const parsed = Number(price);
    return Number.isNaN(parsed) ? null : parsed;
}

/**
 * Convert a raw MongoDB or Mongoose Route document into a plain JSON-safe object.
 */
function serializeRoute(doc) {
    if (!doc) return null;
    const raw = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
    const priceNum = normalizePriceValue(raw.price);
    let departureDateISO = null;
    if (raw.departureDate) {
        const d = new Date(raw.departureDate);
        departureDateISO = Number.isNaN(d.getTime()) ? String(raw.departureDate) : d.toISOString();
    }

    return {
        _id: raw._id ? String(raw._id) : '',
        busId: raw.busId ?? '',
        routeName: raw.routeName ?? '',
        busType: raw.busType ?? '',
        status: raw.status ?? '',
        departureTime: raw.departureTime ?? '',
        arrivalTime: raw.arrivalTime ?? '',
        departureLocation: raw.departureLocation ?? '',
        arrivalLocation: raw.arrivalLocation ?? '',
        departureDate: departureDateISO,
        price: priceNum,
        busImageUrl: raw.busImageUrl ?? '',
        createdAt: raw.createdAt ? new Date(raw.createdAt).toISOString() : undefined,
        updatedAt: raw.updatedAt ? new Date(raw.updatedAt).toISOString() : undefined
    };
}

/**
 * Normalize HH:MM time to zero-padded 24-hour format (e.g. "6:5" -> "06:05" if valid).
 */
function normalizeTimeString(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (!TIME_REGEX.test(trimmed)) return trimmed;
    const [h, m] = trimmed.split(':');
    return `${h.padStart(2, '0')}:${m.padStart(2, '0')}`;
}

/**
 * Calculate travel duration in minutes between HH:MM departure and arrival times.
 */
function calculateDurationMinutes(departureTime, arrivalTime) {
    if (!TIME_REGEX.test(String(departureTime || '').trim()) || !TIME_REGEX.test(String(arrivalTime || '').trim())) {
        return null;
    }
    const [depH, depM] = departureTime.trim().split(':').map(Number);
    const [arrH, arrM] = arrivalTime.trim().split(':').map(Number);
    const depTotal = depH * 60 + depM;
    let arrTotal = arrH * 60 + arrM;
    if (arrTotal === depTotal) return 0;
    if (arrTotal < depTotal) {
        arrTotal += 24 * 60;
    }
    return arrTotal - depTotal;
}

/**
 * Validate HTTP/HTTPS URL syntax.
 */
function isValidHttpUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return false;
    try {
        const parsed = new URL(value.trim());
        return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
        return false;
    }
}

/**
 * Check if URL points to a placeholder domain (e.g. example.com).
 */
function isPlaceholderUrl(value) {
    if (!isValidHttpUrl(value)) return false;
    try {
        const parsed = new URL(value.trim());
        const host = parsed.hostname.toLowerCase();
        return host === 'example.com' || host.endsWith('.example.com') || host === 'localhost';
    } catch {
        return false;
    }
}

/**
 * Normalize and validate a route payload prior to saving.
 * Returns { valid, errors, sanitized }.
 */
function validateRoutePayload(payload, options = {}) {
    const { allowPastDate = false } = options;
    const errors = [];

    const busId = typeof payload.busId === 'string' ? payload.busId.trim().toUpperCase() : '';
    const routeName = typeof payload.routeName === 'string' ? payload.routeName.trim().replace(/\s+/g, ' ') : '';
    const busType = typeof payload.busType === 'string' ? payload.busType.trim() : '';
    const status = typeof payload.status === 'string' ? payload.status.trim() : '';
    const departureLocation = typeof payload.departureLocation === 'string' ? payload.departureLocation.trim().replace(/\s+/g, ' ') : '';
    const arrivalLocation = typeof payload.arrivalLocation === 'string' ? payload.arrivalLocation.trim().replace(/\s+/g, ' ') : '';
    const departureTime = normalizeTimeString(typeof payload.departureTime === 'string' ? payload.departureTime : '');
    const arrivalTime = normalizeTimeString(typeof payload.arrivalTime === 'string' ? payload.arrivalTime : '');
    const busImageUrl = typeof payload.busImageUrl === 'string' ? payload.busImageUrl.trim() : '';
    const price = normalizePriceValue(payload.price);

    // Required & format checks
    if (!busId) {
        errors.push({ field: 'busId', message: 'Bus ID is required' });
    } else if (!BUS_ID_REGEX.test(busId)) {
        errors.push({
            field: 'busId',
            message: 'Bus ID must be 3-20 uppercase alphanumeric characters (e.g., BUS001)'
        });
    }

    if (!routeName) {
        errors.push({ field: 'routeName', message: 'Route name is required' });
    } else if (routeName.length < 3 || routeName.length > 100) {
        errors.push({ field: 'routeName', message: 'Route name must be between 3 and 100 characters' });
    }

    if (!busType) {
        errors.push({ field: 'busType', message: 'Bus type is required' });
    } else if (!ALLOWED_BUS_TYPES.includes(busType)) {
        errors.push({
            field: 'busType',
            message: `Bus type must be one of: ${ALLOWED_BUS_TYPES.join(', ')}`
        });
    }

    if (!status) {
        errors.push({ field: 'status', message: 'Status is required' });
    } else if (!ALLOWED_STATUSES.includes(status)) {
        errors.push({
            field: 'status',
            message: `Status must be one of: ${ALLOWED_STATUSES.join(', ')}`
        });
    }

    if (!departureLocation) {
        errors.push({ field: 'departureLocation', message: 'Departure location is required' });
    }
    if (!arrivalLocation) {
        errors.push({ field: 'arrivalLocation', message: 'Arrival location is required' });
    }
    if (
        departureLocation &&
        arrivalLocation &&
        departureLocation.toLowerCase() === arrivalLocation.toLowerCase()
    ) {
        errors.push({
            field: 'arrivalLocation',
            message: 'Arrival location must be different from departure location'
        });
    }

    if (!departureTime) {
        errors.push({ field: 'departureTime', message: 'Departure time is required' });
    } else if (!STRICT_TIME_REGEX.test(departureTime)) {
        errors.push({ field: 'departureTime', message: 'Departure time must use 24-hour HH:MM format' });
    }

    if (!arrivalTime) {
        errors.push({ field: 'arrivalTime', message: 'Arrival time is required' });
    } else if (!STRICT_TIME_REGEX.test(arrivalTime)) {
        errors.push({ field: 'arrivalTime', message: 'Arrival time must use 24-hour HH:MM format' });
    }

    if (STRICT_TIME_REGEX.test(departureTime) && STRICT_TIME_REGEX.test(arrivalTime)) {
        const duration = calculateDurationMinutes(departureTime, arrivalTime);
        if (duration === null || duration <= 0) {
            errors.push({
                field: 'arrivalTime',
                message: 'Arrival time must be after departure time'
            });
        } else if (duration > 12 * 60) {
            errors.push({
                field: 'arrivalTime',
                message: 'Calculated travel duration exceeds 12 hours — verify departure and arrival times'
            });
        }
    }

    // Departure Date
    let parsedDate = null;
    if (!payload.departureDate) {
        errors.push({ field: 'departureDate', message: 'Departure date is required' });
    } else {
        parsedDate = new Date(payload.departureDate);
        if (Number.isNaN(parsedDate.getTime())) {
            errors.push({ field: 'departureDate', message: 'Departure date is not a valid date' });
            parsedDate = null;
        } else if (!allowPastDate) {
            const todayStart = new Date();
            todayStart.setHours(0, 0, 0, 0);
            const dateOnly = new Date(parsedDate);
            dateOnly.setHours(0, 0, 0, 0);
            if (dateOnly < todayStart) {
                errors.push({
                    field: 'departureDate',
                    message: 'Departure date cannot be in the past'
                });
            }
        }
    }

    // Price
    if (price === null) {
        errors.push({ field: 'price', message: 'Price is required and must be a valid number' });
    } else if (price <= 0) {
        errors.push({ field: 'price', message: 'Price must be greater than 0 LKR' });
    } else if (price > 100000) {
        errors.push({ field: 'price', message: 'Price exceeds maximum allowed value (100,000 LKR)' });
    }

    // Image URL
    if (!busImageUrl) {
        errors.push({ field: 'busImageUrl', message: 'Bus image URL is required' });
    } else if (!isValidHttpUrl(busImageUrl)) {
        errors.push({ field: 'busImageUrl', message: 'Bus image URL must be a valid http(s) URL' });
    } else if (isPlaceholderUrl(busImageUrl)) {
        errors.push({
            field: 'busImageUrl',
            message: 'Placeholder image URLs (e.g., example.com) are not allowed'
        });
    }

    return {
        valid: errors.length === 0,
        errors,
        sanitized: {
            busId,
            routeName,
            busType,
            status,
            departureLocation,
            arrivalLocation,
            departureTime,
            arrivalTime,
            departureDate: parsedDate,
            price: price !== null ? Math.round(price * 100) / 100 : null,
            busImageUrl
        }
    };
}

/**
 * Format a field value consistently for diff comparison.
 */
function normalizeComparableValue(field, val) {
    if (val === undefined || val === null) return null;
    if (field === 'departureDate') {
        const d = new Date(val);
        return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().split('T')[0];
    }
    if (field === 'price') {
        return normalizePriceValue(val);
    }
    return val;
}

/**
 * Compute field-level changes between two serialized route snapshots.
 */
function computeRecordDiff(previousRecord, updatedRecord) {
    const changes = [];
    for (const field of TRACKED_ROUTE_FIELDS) {
        const prevVal = previousRecord ? normalizeComparableValue(field, previousRecord[field]) : null;
        const nextVal = updatedRecord ? normalizeComparableValue(field, updatedRecord[field]) : null;
        if (JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
            changes.push({
                field,
                previousValue: prevVal,
                updatedValue: nextVal
            });
        }
    }
    return changes;
}

module.exports = {
    ALLOWED_STATUSES,
    ALLOWED_BUS_TYPES,
    TIME_REGEX,
    STRICT_TIME_REGEX,
    BUS_ID_REGEX,
    TRACKED_ROUTE_FIELDS,
    normalizePriceValue,
    serializeRoute,
    normalizeTimeString,
    calculateDurationMinutes,
    isValidHttpUrl,
    isPlaceholderUrl,
    validateRoutePayload,
    computeRecordDiff
};
