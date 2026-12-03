const mongoose = require('mongoose');
const Route = require('../models/Route');
const {
    ALLOWED_STATUSES,
    ALLOWED_BUS_TYPES,
    STRICT_TIME_REGEX,
    TIME_REGEX,
    BUS_ID_REGEX,
    normalizePriceValue,
    serializeRoute,
    normalizeTimeString,
    calculateDurationMinutes,
    isValidHttpUrl,
    isPlaceholderUrl
} = require('./routeValidator');

const RELATED_COLLECTIONS = ['bookings', 'buspasses', 'seats', 'buses', 'busmaintenances'];

/**
 * Build canonical routeName from departure and arrival locations.
 */
function buildCanonicalRouteName(departureLocation, arrivalLocation) {
    const from = String(departureLocation || '').trim().replace(/\s+/g, ' ');
    const to = String(arrivalLocation || '').trim().replace(/\s+/g, ' ');
    if (!from || !to) return '';
    return `${from} - ${to}`;
}

/**
 * Format current local date/time strings consistently for audit records.
 */
function getAuditDateTime(date = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    const performedDate = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    const performedTime = `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
    return {
        performedDate,
        performedTime,
        timestamp: date
    };
}

/**
 * Generate the next available BUS### identifier based on existing busIds.
 */
function suggestNextBusId(existingRoutes) {
    let maxNum = 0;
    for (const r of existingRoutes) {
        const match = String(r.busId || '').trim().toUpperCase().match(/^BUS(\d+)$/);
        if (match) {
            const num = parseInt(match[1], 10);
            if (num < 900 && num > maxNum) {
                maxNum = num;
            }
        }
    }
    return `BUS${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Inspect related MongoDB collections for references to a specific route document.
 * Ensures referential integrity before deletion or busId changes.
 */
async function checkRouteReferences(routeDoc) {
    if (mongoose.connection.readyState !== 1 || !routeDoc) {
        return { hasReferences: false, totalReferences: 0, details: [] };
    }

    const db = mongoose.connection.db;
    const existingColNames = (await db.listCollections().toArray()).map((c) => c.name);
    const routeObjectId = mongoose.Types.ObjectId.isValid(routeDoc._id)
        ? new mongoose.Types.ObjectId(routeDoc._id)
        : null;
    const routeIdStr = String(routeDoc._id);
    const busId = routeDoc.busId ? String(routeDoc.busId).trim().toUpperCase() : null;

    const details = [];
    let totalReferences = 0;

    for (const colName of RELATED_COLLECTIONS) {
        if (!existingColNames.includes(colName)) continue;

        const orConditions = [];
        if (routeObjectId) {
            orConditions.push({ routeId: routeObjectId }, { route: routeObjectId });
        }
        orConditions.push({ routeId: routeIdStr }, { route: routeIdStr });
        if (busId) {
            orConditions.push({ busId });
        }

        if (orConditions.length === 0) continue;

        const count = await db.collection(colName).countDocuments({ $or: orConditions });
        if (count > 0) {
            details.push({ collection: colName, count });
            totalReferences += count;
        }
    }

    return {
        hasReferences: totalReferences > 0,
        totalReferences,
        details
    };
}

/**
 * Cascade busId updates to any related collections referencing the old busId.
 */
async function cascadeBusIdUpdate(oldBusId, newBusId) {
    if (mongoose.connection.readyState !== 1 || !oldBusId || !newBusId || oldBusId === newBusId) {
        return [];
    }

    const db = mongoose.connection.db;
    const existingColNames = (await db.listCollections().toArray()).map((c) => c.name);
    const updatedCollections = [];

    for (const colName of RELATED_COLLECTIONS) {
        if (!existingColNames.includes(colName)) continue;
        const result = await db
            .collection(colName)
            .updateMany({ busId: oldBusId }, { $set: { busId: newBusId } });
        if (result.modifiedCount > 0) {
            updatedCollections.push({ collection: colName, modifiedCount: result.modifiedCount });
        }
    }

    return updatedCollections;
}

/**
 * Read-only comprehensive scan of the database for missing, incorrect,
 * duplicate, inconsistent, and relational integrity issues.
 */
async function scanDatabaseForIssues() {
    if (mongoose.connection.readyState !== 1) {
        throw new Error('Database is not connected. Connect MongoDB to run Data Fix scan.');
    }

    // Read raw documents so even schema-violating legacy documents are caught
    const rawRoutes = await Route.collection.find({}).toArray();
    const serializedRoutes = rawRoutes.map(serializeRoute);
    const issues = [];

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayISO = todayStart.toISOString().split('T')[0];

    const busIdMap = new Map();
    const scheduleMap = new Map();
    const routeNameTimeMap = new Map();
    const directionPairs = new Map();

    // Pass 1: Record-level validation & grouping for duplicates/pairs
    for (const raw of rawRoutes) {
        const record = serializeRoute(raw);
        const recordId = record._id;
        const recordLabel = `${record.busId || 'UNKNOWN'} (${record.routeName || 'Unnamed Route'})`;
        const busIdTrimmedEarly = String(raw.busId || '').trim();
        const isSuspectedTestRecord =
            /^test\b/i.test(String(raw.routeName || '').trim()) ||
            /^BUS9\d{2}$/i.test(busIdTrimmedEarly) ||
            isPlaceholderUrl(raw.busImageUrl);

        const pushIssue = ({
            category,
            severity,
            field,
            title,
            description,
            currentValue,
            suggestedValue = null,
            autoFixable = false,
            actionType = 'UPDATE',
            extra = {}
        }) => {
            issues.push({
                id: `${recordId}:${category}:${field}:${issues.length + 1}`,
                recordId,
                recordLabel,
                collection: 'routes',
                category,
                severity,
                field,
                title,
                description,
                currentValue,
                suggestedValue,
                // Never auto-fix sub-fields of a suspected test/placeholder record so bulk fixes stay safe
                autoFixable: isSuspectedTestRecord ? false : autoFixable,
                actionType,
                record,
                ...extra
            });
        };

        // --- 1. MISSING DATA CHECKS ---
        const requiredStringFields = [
            { key: 'busId', label: 'Bus ID' },
            { key: 'routeName', label: 'Route Name' },
            { key: 'busType', label: 'Bus Type' },
            { key: 'status', label: 'Status' },
            { key: 'departureLocation', label: 'Departure Location' },
            { key: 'arrivalLocation', label: 'Arrival Location' },
            { key: 'departureTime', label: 'Departure Time' },
            { key: 'arrivalTime', label: 'Arrival Time' },
            { key: 'busImageUrl', label: 'Bus Image URL' }
        ];

        for (const { key, label } of requiredStringFields) {
            const val = raw[key];
            if (val === undefined || val === null || String(val).trim() === '') {
                pushIssue({
                    category: 'missing',
                    severity: 'critical',
                    field: key,
                    title: `Missing ${label}`,
                    description: `${label} is missing or empty on this route record.`,
                    currentValue: val ?? null,
                    suggestedValue: key === 'status' ? 'Pending' : key === 'routeName'
                        ? buildCanonicalRouteName(raw.departureLocation, raw.arrivalLocation) || null
                        : null,
                    autoFixable: key === 'status' || (key === 'routeName' && Boolean(raw.departureLocation && raw.arrivalLocation))
                });
            }
        }

        if (!raw.departureDate) {
            pushIssue({
                category: 'missing',
                severity: 'critical',
                field: 'departureDate',
                title: 'Missing Departure Date',
                description: 'Departure date is missing.',
                currentValue: null,
                suggestedValue: todayISO,
                autoFixable: true
            });
        }

        const priceNum = normalizePriceValue(raw.price);
        if (priceNum === null) {
            pushIssue({
                category: 'missing',
                severity: 'critical',
                field: 'price',
                title: 'Missing or Non-Numeric Price',
                description: 'Ticket price is missing or cannot be parsed as a valid number.',
                currentValue: raw.price ?? null,
                suggestedValue: null,
                autoFixable: false
            });
        }

        // --- 2. INCORRECT / INVALID DATA CHECKS ---
        const busIdTrimmed = String(raw.busId || '').trim();
        if (busIdTrimmed) {
            const upperBusId = busIdTrimmed.toUpperCase();
            if (!BUS_ID_REGEX.test(upperBusId)) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'busId',
                    title: 'Invalid Bus ID Format',
                    description: 'Bus ID should be 3–20 uppercase alphanumeric characters (e.g., BUS001).',
                    currentValue: raw.busId
                });
            } else if (raw.busId !== upperBusId) {
                pushIssue({
                    category: 'inconsistent',
                    severity: 'warning',
                    field: 'busId',
                    title: 'Unnormalized Bus ID',
                    description: 'Bus ID contains leading/trailing whitespace or lowercase characters.',
                    currentValue: raw.busId,
                    suggestedValue: upperBusId,
                    autoFixable: true
                });
            }
        }

        if (raw.status && !ALLOWED_STATUSES.includes(String(raw.status).trim())) {
            pushIssue({
                category: 'incorrect',
                severity: 'critical',
                field: 'status',
                title: 'Invalid Route Status',
                description: `Status "${raw.status}" is not allowed. Must be one of: ${ALLOWED_STATUSES.join(', ')}.`,
                currentValue: raw.status,
                suggestedValue: String(raw.status).trim().toLowerCase() === 'inactive' ? 'Cancelled' : 'Pending',
                autoFixable: true
            });
        }

        if (raw.busType && !ALLOWED_BUS_TYPES.includes(String(raw.busType).trim())) {
            pushIssue({
                category: 'incorrect',
                severity: 'warning',
                field: 'busType',
                title: 'Non-Standard Bus Type',
                description: `Bus type "${raw.busType}" is not in standard types (${ALLOWED_BUS_TYPES.join(', ')}).`,
                currentValue: raw.busType,
                suggestedValue: 'Normal',
                autoFixable: false
            });
        }

        const depTimeStr = String(raw.departureTime || '');
        const arrTimeStr = String(raw.arrivalTime || '');
        if (depTimeStr.trim()) {
            if (!TIME_REGEX.test(depTimeStr.trim())) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'departureTime',
                    title: 'Invalid Departure Time Format',
                    description: `Departure time "${depTimeStr}" does not match 24-hour HH:MM format.`,
                    currentValue: depTimeStr
                });
            } else if (depTimeStr !== normalizeTimeString(depTimeStr)) {
                pushIssue({
                    category: 'inconsistent',
                    severity: 'warning',
                    field: 'departureTime',
                    title: 'Unnormalized Departure Time',
                    description: 'Departure time has extra spaces or missing leading zero.',
                    currentValue: depTimeStr,
                    suggestedValue: normalizeTimeString(depTimeStr),
                    autoFixable: true
                });
            }
        }

        if (arrTimeStr.trim()) {
            if (!TIME_REGEX.test(arrTimeStr.trim())) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'arrivalTime',
                    title: 'Invalid Arrival Time Format',
                    description: `Arrival time "${arrTimeStr}" does not match 24-hour HH:MM format.`,
                    currentValue: arrTimeStr
                });
            } else if (arrTimeStr !== normalizeTimeString(arrTimeStr)) {
                pushIssue({
                    category: 'inconsistent',
                    severity: 'warning',
                    field: 'arrivalTime',
                    title: 'Unnormalized Arrival Time',
                    description: 'Arrival time has extra spaces or missing leading zero.',
                    currentValue: arrTimeStr,
                    suggestedValue: normalizeTimeString(arrTimeStr),
                    autoFixable: true
                });
            }
        }

        if (TIME_REGEX.test(depTimeStr.trim()) && TIME_REGEX.test(arrTimeStr.trim())) {
            const duration = calculateDurationMinutes(depTimeStr.trim(), arrTimeStr.trim());
            if (duration === 0) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'arrivalTime',
                    title: 'Identical Departure and Arrival Times',
                    description: 'Departure time and arrival time cannot be identical.',
                    currentValue: `${depTimeStr.trim()} -> ${arrTimeStr.trim()}`
                });
            } else if (duration > 12 * 60) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'warning',
                    field: 'arrivalTime',
                    title: 'Unusual Travel Duration',
                    description: `Calculated travel duration is ${Math.floor(duration / 60)}h ${duration % 60}m (>12 hours). Arrival time may be earlier than departure time.`,
                    currentValue: `${depTimeStr.trim()} -> ${arrTimeStr.trim()}`
                });
            }
        }

        const depLocTrimmed = String(raw.departureLocation || '').trim();
        const arrLocTrimmed = String(raw.arrivalLocation || '').trim();
        if (depLocTrimmed && arrLocTrimmed && depLocTrimmed.toLowerCase() === arrLocTrimmed.toLowerCase()) {
            pushIssue({
                category: 'incorrect',
                severity: 'critical',
                field: 'arrivalLocation',
                title: 'Same Departure and Arrival Location',
                description: `Departure and arrival locations are both "${depLocTrimmed}".`,
                currentValue: `${depLocTrimmed} -> ${arrLocTrimmed}`
            });
        }

        if (priceNum !== null) {
            if (priceNum <= 0) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'price',
                    title: 'Invalid Non-Positive Price',
                    description: `Price (${priceNum}) must be greater than 0 LKR.`,
                    currentValue: priceNum
                });
            } else if (!Number.isInteger(priceNum)) {
                pushIssue({
                    category: 'inconsistent',
                    severity: 'info',
                    field: 'price',
                    title: 'Fractional LKR Price',
                    description: `Price LKR ${priceNum} contains fractional cents while standard bus fares use whole LKR amounts.`,
                    currentValue: priceNum,
                    suggestedValue: Math.round(priceNum),
                    autoFixable: true
                });
            }
        }

        if (raw.busImageUrl && String(raw.busImageUrl).trim()) {
            const urlVal = String(raw.busImageUrl).trim();
            if (!isValidHttpUrl(urlVal)) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'busImageUrl',
                    title: 'Invalid Bus Image URL',
                    description: 'Bus image URL is not a valid http(s) URL.',
                    currentValue: urlVal
                });
            } else if (isPlaceholderUrl(urlVal)) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'busImageUrl',
                    title: 'Placeholder / Test Image URL',
                    description: `Bus image URL "${urlVal}" points to a placeholder domain (example.com).`,
                    currentValue: urlVal
                });
            }
        }

        if (raw.departureDate) {
            const parsedDate = new Date(raw.departureDate);
            if (Number.isNaN(parsedDate.getTime())) {
                pushIssue({
                    category: 'incorrect',
                    severity: 'critical',
                    field: 'departureDate',
                    title: 'Corrupted Departure Date',
                    description: 'Departure date value cannot be parsed as a valid date.',
                    currentValue: raw.departureDate,
                    suggestedValue: todayISO,
                    autoFixable: true
                });
            } else {
                const dateOnly = new Date(parsedDate);
                dateOnly.setHours(0, 0, 0, 0);
                if (dateOnly < todayStart) {
                    pushIssue({
                        category: 'incorrect',
                        severity: 'warning',
                        field: 'departureDate',
                        title: 'Outdated Departure Date',
                        description: `Departure date (${parsedDate.toISOString().split('T')[0]}) is in the past and fails current schema date validation on updates.`,
                        currentValue: parsedDate.toISOString().split('T')[0],
                        suggestedValue: todayISO,
                        autoFixable: true
                    });
                }
            }
        }

        // Placeholder / test record detection
        const isTestRecord =
            /^test\b/i.test(String(raw.routeName || '').trim()) ||
            /^BUS9\d{2}$/i.test(busIdTrimmed) ||
            isPlaceholderUrl(raw.busImageUrl);
        if (isTestRecord) {
            pushIssue({
                category: 'incorrect',
                severity: 'critical',
                field: 'record',
                title: 'Suspected Test / Placeholder Record',
                description: `Record "${recordLabel}" appears to be test or dummy data (e.g., Test Route / BUS999 / example.com). Review or remove it.`,
                currentValue: `${record.busId} | ${record.routeName}`,
                suggestedValue: 'Remove invalid test record',
                autoFixable: false,
                actionType: 'DELETE'
            });
        }

        // --- 3. INCONSISTENT DATA CHECKS ---
        // Leading/trailing or duplicate whitespace on locations & busType
        for (const key of ['departureLocation', 'arrivalLocation', 'busType']) {
            if (typeof raw[key] === 'string' && raw[key] !== raw[key].trim().replace(/\s+/g, ' ')) {
                pushIssue({
                    category: 'inconsistent',
                    severity: 'warning',
                    field: key,
                    title: `Extra Whitespace in ${key}`,
                    description: `Field "${key}" contains extra leading, trailing, or internal spaces.`,
                    currentValue: raw[key],
                    suggestedValue: raw[key].trim().replace(/\s+/g, ' '),
                    autoFixable: true
                });
            }
        }

        // Route Name consistency with "Departure - Arrival"
        if (depLocTrimmed && arrLocTrimmed && raw.routeName) {
            const canonical = buildCanonicalRouteName(depLocTrimmed, arrLocTrimmed);
            if (String(raw.routeName) !== canonical) {
                const rawNameLower = String(raw.routeName).toLowerCase();
                const containsBoth =
                    rawNameLower.includes(depLocTrimmed.toLowerCase()) &&
                    rawNameLower.includes(arrLocTrimmed.toLowerCase());

                pushIssue({
                    category: 'inconsistent',
                    severity: containsBoth ? 'warning' : 'critical',
                    field: 'routeName',
                    title: containsBoth
                        ? 'Inconsistent Route Name Formatting'
                        : 'Route Name Mismatches Locations',
                    description: containsBoth
                        ? `Route name "${raw.routeName}" has inconsistent hyphen/space formatting. Standard format is "${canonical}".`
                        : `Route name "${raw.routeName}" does not match departure "${depLocTrimmed}" and arrival "${arrLocTrimmed}".`,
                    currentValue: raw.routeName,
                    suggestedValue: canonical,
                    autoFixable: true
                });
            }
        }

        // --- Collect maps for Pass 2 (Duplicates & Return Pairs) ---
        if (busIdTrimmed) {
            const key = busIdTrimmed.toUpperCase();
            if (!busIdMap.has(key)) busIdMap.set(key, []);
            busIdMap.get(key).push(record);
        }

        if (depLocTrimmed && arrLocTrimmed && depTimeStr.trim() && arrTimeStr.trim()) {
            const schedKey = `${depLocTrimmed.toLowerCase()}|${arrLocTrimmed.toLowerCase()}|${normalizeTimeString(depTimeStr)}|${normalizeTimeString(arrTimeStr)}`;
            if (!scheduleMap.has(schedKey)) scheduleMap.set(schedKey, []);
            scheduleMap.get(schedKey).push(record);
        }

        if (raw.routeName && depTimeStr.trim()) {
            const rtKey = `${String(raw.routeName).trim().toLowerCase().replace(/\s*-\s*/g, ' - ')}|${normalizeTimeString(depTimeStr)}`;
            if (!routeNameTimeMap.has(rtKey)) routeNameTimeMap.set(rtKey, []);
            routeNameTimeMap.get(rtKey).push(record);
        }

        if (depLocTrimmed && arrLocTrimmed && !isTestRecord) {
            const pairKey = [depLocTrimmed.toLowerCase(), arrLocTrimmed.toLowerCase()].sort().join('::');
            if (!directionPairs.has(pairKey)) directionPairs.set(pairKey, []);
            directionPairs.get(pairKey).push(record);
        }
    }

    // Pass 2: Duplicate detection
    for (const [busId, records] of busIdMap.entries()) {
        if (records.length > 1) {
            records.slice(1).forEach((dupRecord, idx) => {
                issues.push({
                    id: `${dupRecord._id}:duplicate:busId:${idx + 1}`,
                    recordId: dupRecord._id,
                    recordLabel: `${dupRecord.busId} (${dupRecord.routeName})`,
                    collection: 'routes',
                    category: 'duplicate',
                    severity: 'critical',
                    field: 'busId',
                    title: 'Duplicate Bus ID',
                    description: `Bus ID "${busId}" is shared by ${records.length} records. Each bus route must have a unique Bus ID.`,
                    currentValue: dupRecord.busId,
                    suggestedValue: `Remove duplicate or assign ${suggestNextBusId(serializedRoutes)}`,
                    autoFixable: false,
                    actionType: 'DELETE',
                    record: dupRecord,
                    relatedRecordIds: records.map((r) => r._id)
                });
            });
        }
    }

    const reportedScheduleIds = new Set();
    for (const [, records] of scheduleMap.entries()) {
        if (records.length > 1) {
            records.slice(1).forEach((dupRecord, idx) => {
                reportedScheduleIds.add(dupRecord._id);
                issues.push({
                    id: `${dupRecord._id}:duplicate:schedule:${idx + 1}`,
                    recordId: dupRecord._id,
                    recordLabel: `${dupRecord.busId} (${dupRecord.routeName})`,
                    collection: 'routes',
                    category: 'duplicate',
                    severity: 'critical',
                    field: 'schedule',
                    title: 'Duplicate Route Schedule',
                    description: `Duplicate schedule detected: ${dupRecord.departureLocation} -> ${dupRecord.arrivalLocation} (${dupRecord.departureTime} - ${dupRecord.arrivalTime}) matches ${records[0].busId}.`,
                    currentValue: `${dupRecord.departureLocation} -> ${dupRecord.arrivalLocation} @ ${dupRecord.departureTime}`,
                    suggestedValue: 'Delete duplicate schedule record',
                    autoFixable: false,
                    actionType: 'DELETE',
                    record: dupRecord,
                    relatedRecordIds: records.map((r) => r._id)
                });
            });
        }
    }

    for (const [, records] of routeNameTimeMap.entries()) {
        if (records.length > 1) {
            records.slice(1).forEach((dupRecord, idx) => {
                if (reportedScheduleIds.has(dupRecord._id)) return;
                issues.push({
                    id: `${dupRecord._id}:duplicate:routeTime:${idx + 1}`,
                    recordId: dupRecord._id,
                    recordLabel: `${dupRecord.busId} (${dupRecord.routeName})`,
                    collection: 'routes',
                    category: 'duplicate',
                    severity: 'warning',
                    field: 'departureTime',
                    title: 'Duplicate Route & Departure Time',
                    description: `Route "${dupRecord.routeName}" departing at ${dupRecord.departureTime} duplicates ${records[0].busId}.`,
                    currentValue: `${dupRecord.routeName} @ ${dupRecord.departureTime}`,
                    suggestedValue: 'Review or delete duplicate',
                    autoFixable: false,
                    actionType: 'DELETE',
                    record: dupRecord,
                    relatedRecordIds: records.map((r) => r._id)
                });
            });
        }
    }

    // Pass 3: Corridor Symmetry & Consistency (Missing Return Routes + Fare/Type Mismatches)
    let nextBusNumOffset = 0;
    for (const [, corridorRecords] of directionPairs.entries()) {
        const directions = new Map();
        for (const rec of corridorRecords) {
            const dirKey = `${rec.departureLocation.toLowerCase()}->${rec.arrivalLocation.toLowerCase()}`;
            if (!directions.has(dirKey)) directions.set(dirKey, []);
            directions.get(dirKey).push(rec);
        }

        if (directions.size === 1) {
            const sample = corridorRecords[0];
            // Only flag missing return route for SLIIT campus corridors
            const involvesCampus =
                sample.departureLocation.toLowerCase().includes('sliit') ||
                sample.arrivalLocation.toLowerCase().includes('sliit');

            if (involvesCampus) {
                const suggestedReturnName = buildCanonicalRouteName(
                    sample.arrivalLocation,
                    sample.departureLocation
                );
                const baseNextId = suggestNextBusId(serializedRoutes);
                const baseNum = parseInt(baseNextId.replace('BUS', ''), 10) + nextBusNumOffset;
                nextBusNumOffset += 1;
                const suggestedBusId = `BUS${String(baseNum).padStart(3, '0')}`;

                const isMorning = parseInt(String(sample.departureTime || '06').split(':')[0], 10) < 12;

                issues.push({
                    id: `${sample._id}:missing:returnRoute`,
                    recordId: sample._id,
                    recordLabel: `${sample.busId} (${sample.routeName})`,
                    collection: 'routes',
                    category: 'missing',
                    severity: 'warning',
                    field: 'returnRoute',
                    title: 'Missing Return Route',
                    description: `Outbound route "${sample.departureLocation} -> ${sample.arrivalLocation}" has no matching return route "${suggestedReturnName}".`,
                    currentValue: 'No return route in database',
                    suggestedValue: `Create ${suggestedBusId} (${suggestedReturnName})`,
                    autoFixable: false,
                    actionType: 'CREATE',
                    record: sample,
                    prefillRecord: {
                        busId: suggestedBusId,
                        routeName: suggestedReturnName,
                        busType: sample.busType || 'AC',
                        status: 'Certified',
                        departureLocation: sample.arrivalLocation,
                        arrivalLocation: sample.departureLocation,
                        departureTime: isMorning ? '18:00' : '06:00',
                        arrivalTime: isMorning ? '19:30' : '07:30',
                        departureDate: todayISO,
                        price: sample.price ? Math.round(sample.price) : 1500,
                        busImageUrl: sample.busImageUrl || ''
                    }
                });
            }
        } else if (directions.size === 2) {
            const [dirA, dirB] = Array.from(directions.values());
            const recA = dirA[0];
            const recB = dirB[0];
            if (recA.price !== null && recB.price !== null && recA.price !== recB.price) {
                issues.push({
                    id: `${recB._id}:inconsistent:returnPrice`,
                    recordId: recB._id,
                    recordLabel: `${recB.busId} (${recB.routeName})`,
                    collection: 'routes',
                    category: 'inconsistent',
                    severity: 'warning',
                    field: 'price',
                    title: 'Outbound / Return Price Mismatch',
                    description: `Return route ${recB.busId} price (LKR ${recB.price}) differs from paired route ${recA.busId} (LKR ${recA.price}).`,
                    currentValue: recB.price,
                    suggestedValue: recA.price,
                    autoFixable: false,
                    actionType: 'UPDATE',
                    record: recB
                });
            }
            if (recA.busType && recB.busType && recA.busType !== recB.busType) {
                issues.push({
                    id: `${recB._id}:inconsistent:returnBusType`,
                    recordId: recB._id,
                    recordLabel: `${recB.busId} (${recB.routeName})`,
                    collection: 'routes',
                    category: 'inconsistent',
                    severity: 'info',
                    field: 'busType',
                    title: 'Outbound / Return Bus Type Mismatch',
                    description: `Return route ${recB.busId} busType (${recB.busType}) differs from paired route ${recA.busId} (${recA.busType}).`,
                    currentValue: recB.busType,
                    suggestedValue: recA.busType,
                    autoFixable: false,
                    actionType: 'UPDATE',
                    record: recB
                });
            }
        }
    }

    // Pass 4: Cross-Collection Relational Integrity Scan
    const db = mongoose.connection.db;
    const existingColNames = (await db.listCollections().toArray()).map((c) => c.name);
    const validRouteIds = new Set(serializedRoutes.map((r) => r._id));
    const validBusIds = new Set(serializedRoutes.map((r) => String(r.busId || '').trim().toUpperCase()));
    const relatedCollectionStats = [];

    for (const colName of RELATED_COLLECTIONS) {
        if (!existingColNames.includes(colName)) continue;
        const docs = await db.collection(colName).find({}).toArray();
        relatedCollectionStats.push({ collection: colName, count: docs.length });

        for (const doc of docs) {
            const refRouteId = doc.routeId || doc.route;
            if (refRouteId && !validRouteIds.has(String(refRouteId))) {
                issues.push({
                    id: `${doc._id}:integrity:${colName}:routeId`,
                    recordId: String(doc._id),
                    recordLabel: `${colName} #${String(doc._id).slice(-6)}`,
                    collection: colName,
                    category: 'integrity',
                    severity: 'critical',
                    field: 'routeId',
                    title: `Orphaned Route Reference in ${colName}`,
                    description: `Document in "${colName}" references routeId "${refRouteId}" which does not exist in routes.`,
                    currentValue: String(refRouteId),
                    suggestedValue: 'Re-link to an existing route or remove orphan record',
                    autoFixable: false,
                    actionType: 'REVIEW',
                    record: doc
                });
            }

            if (doc.busId && !validBusIds.has(String(doc.busId).trim().toUpperCase())) {
                issues.push({
                    id: `${doc._id}:integrity:${colName}:busId`,
                    recordId: String(doc._id),
                    recordLabel: `${colName} #${String(doc._id).slice(-6)}`,
                    collection: colName,
                    category: 'integrity',
                    severity: 'warning',
                    field: 'busId',
                    title: `Unmatched Bus ID in ${colName}`,
                    description: `Document in "${colName}" references busId "${doc.busId}" which has no matching route.`,
                    currentValue: String(doc.busId),
                    suggestedValue: 'Create missing route or update busId',
                    autoFixable: false,
                    actionType: 'REVIEW',
                    record: doc
                });
            }
        }
    }

    // Build summary
    const affectedRecordIds = new Set(issues.map((i) => i.recordId));
    const summary = {
        totalRecordsScanned: serializedRoutes.length,
        totalIssues: issues.length,
        affectedRecords: affectedRecordIds.size,
        cleanRecords: Math.max(0, serializedRoutes.length - affectedRecordIds.size),
        autoFixableIssues: issues.filter((i) => i.autoFixable).length,
        byCategory: {
            missing: issues.filter((i) => i.category === 'missing').length,
            incorrect: issues.filter((i) => i.category === 'incorrect').length,
            duplicate: issues.filter((i) => i.category === 'duplicate').length,
            inconsistent: issues.filter((i) => i.category === 'inconsistent').length,
            integrity: issues.filter((i) => i.category === 'integrity').length
        },
        bySeverity: {
            critical: issues.filter((i) => i.severity === 'critical').length,
            warning: issues.filter((i) => i.severity === 'warning').length,
            info: issues.filter((i) => i.severity === 'info').length
        },
        nextSuggestedBusId: suggestNextBusId(serializedRoutes),
        relatedCollections: relatedCollectionStats,
        scannedAt: new Date().toISOString()
    };

    return {
        summary,
        issues,
        routes: serializedRoutes
    };
}

module.exports = {
    RELATED_COLLECTIONS,
    buildCanonicalRouteName,
    getAuditDateTime,
    suggestNextBusId,
    checkRouteReferences,
    cascadeBusIdUpdate,
    scanDatabaseForIssues
};
