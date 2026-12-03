const mongoose = require('mongoose');
const Route = require('../models/Route');
const DataFixAuditLog = require('../models/DataFixAuditLog');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const {
    serializeRoute,
    validateRoutePayload,
    computeRecordDiff,
    normalizeTimeString
} = require('../utils/routeValidator');
const {
    scanDatabaseForIssues,
    checkRouteReferences,
    cascadeBusIdUpdate,
    getAuditDateTime
} = require('../utils/dataIntegrity');

function ensureDbConnected() {
    if (mongoose.connection.readyState !== 1) {
        throw new AppError(
            'MongoDB is not connected. Please ensure MongoDB is running before using Data Fix.',
            503
        );
    }
}

function safeDateKey(val) {
    if (!val) return '';
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString().split('T')[0];
}

async function findRawRouteById(id) {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        return null;
    }
    return Route.collection.findOne({ _id: new mongoose.Types.ObjectId(id) });
}

async function checkUniquenessAndScheduleConflict(sanitized, excludeId = null) {
    const errors = [];
    const excludeObjId =
        excludeId && mongoose.Types.ObjectId.isValid(excludeId)
            ? new mongoose.Types.ObjectId(excludeId)
            : null;

    // 1. Unique Bus ID check (case-insensitive)
    const busIdFilter = {
        busId: { $regex: `^${sanitized.busId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, $options: 'i' }
    };
    if (excludeObjId) {
        busIdFilter._id = { $ne: excludeObjId };
    }
    const existingBus = await Route.collection.findOne(busIdFilter);
    if (existingBus) {
        errors.push({
            field: 'busId',
            message: `Bus ID "${sanitized.busId}" already exists on route "${existingBus.routeName || existingBus._id}"`
        });
    }

    // 2. Duplicate schedule check (same departure/arrival locations & times)
    const allOtherRoutes = await Route.collection
        .find(excludeObjId ? { _id: { $ne: excludeObjId } } : {})
        .toArray();

    const duplicateSchedule = allOtherRoutes.find((other) => {
        const sameFrom =
            String(other.departureLocation || '').trim().toLowerCase() ===
            sanitized.departureLocation.toLowerCase();
        const sameTo =
            String(other.arrivalLocation || '').trim().toLowerCase() ===
            sanitized.arrivalLocation.toLowerCase();
        const sameDep =
            normalizeTimeString(String(other.departureTime || '')) === sanitized.departureTime;
        const sameArr =
            normalizeTimeString(String(other.arrivalTime || '')) === sanitized.arrivalTime;
        return sameFrom && sameTo && sameDep && sameArr;
    });

    if (duplicateSchedule) {
        errors.push({
            field: 'departureTime',
            message: `Schedule conflict: ${duplicateSchedule.busId} already operates ${sanitized.departureLocation} -> ${sanitized.arrivalLocation} (${sanitized.departureTime} - ${sanitized.arrivalTime})`
        });
    }

    return errors;
}

/**
 * GET /api/data-fix/scan
 * Read-only scan of database records for missing, incorrect, duplicate,
 * inconsistent, and relational integrity issues.
 */
const scanData = catchAsync(async (req, res) => {
    ensureDbConnected();
    const scanResult = await scanDatabaseForIssues();

    res.status(200).json({
        success: true,
        message: `Scan completed: ${scanResult.summary.totalIssues} issue(s) identified across ${scanResult.summary.totalRecordsScanned} route record(s).`,
        data: scanResult
    });
});

/**
 * POST /api/data-fix/validate
 * Dry-run validation & diff preview before saving changes.
 */
const validateRecord = catchAsync(async (req, res) => {
    ensureDbConnected();
    const { recordId, payload = {} } = req.body || {};

    let existingRaw = null;
    let keepUnchangedPastDate = false;
    if (recordId) {
        existingRaw = await findRawRouteById(recordId);
        if (existingRaw && existingRaw.departureDate && payload.departureDate) {
            const existingDateStr = safeDateKey(existingRaw.departureDate);
            const incomingDateStr = safeDateKey(payload.departureDate);
            if (existingDateStr && existingDateStr === incomingDateStr) {
                keepUnchangedPastDate = true;
            }
        }
    }

    const validation = validateRoutePayload(payload, { allowPastDate: keepUnchangedPastDate });
    const conflictErrors = validation.valid
        ? await checkUniquenessAndScheduleConflict(validation.sanitized, recordId || null)
        : [];
    const allErrors = [...validation.errors, ...conflictErrors];

    let changes = [];
    let references = { hasReferences: false, totalReferences: 0, details: [] };

    if (existingRaw) {
        const prevSerialized = serializeRoute(existingRaw);
        const nextSerialized = serializeRoute({
            ...existingRaw,
            ...validation.sanitized,
            _id: existingRaw._id
        });
        changes = computeRecordDiff(prevSerialized, nextSerialized);
        references = await checkRouteReferences(existingRaw);
    }

    res.status(200).json({
        success: allErrors.length === 0,
        valid: allErrors.length === 0,
        errors: allErrors,
        data: {
            sanitized: validation.sanitized,
            changes,
            references
        }
    });
});

/**
 * GET /api/data-fix/records/:id/references
 * Inspect related collections for references to a route before edit/delete.
 */
const getRecordReferences = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const existingRaw = await findRawRouteById(req.params.id);
    if (!existingRaw) {
        return next(new AppError('Route record not found', 404));
    }

    const references = await checkRouteReferences(existingRaw);
    res.status(200).json({
        success: true,
        data: {
            record: serializeRoute(existingRaw),
            references
        }
    });
});

/**
 * POST /api/data-fix/records
 * Add a validated missing route record and log the action in the audit log.
 */
const addMissingRecord = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const { reason = '', issueCategory = 'missing', confirmed = false, ...payload } = req.body || {};

    if (confirmed !== true) {
        return next(
            new AppError('Explicit administrator confirmation is required before adding a record.', 400)
        );
    }

    const validation = validateRoutePayload(payload, { allowPastDate: false });
    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed. Please correct the highlighted fields.',
            errors: validation.errors
        });
    }

    const conflictErrors = await checkUniquenessAndScheduleConflict(validation.sanitized);
    if (conflictErrors.length > 0) {
        return res.status(409).json({
            success: false,
            message: conflictErrors[0].message,
            errors: conflictErrors
        });
    }

    const createdDoc = await Route.create(validation.sanitized);
    const createdSerialized = serializeRoute(createdDoc);
    const changes = computeRecordDiff(null, createdSerialized);
    const auditTime = getAuditDateTime();

    const auditEntry = await DataFixAuditLog.create({
        action: 'CREATE',
        collectionName: 'routes',
        recordId: createdSerialized._id,
        recordLabel: `${createdSerialized.busId} (${createdSerialized.routeName})`,
        issueCategory: ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'].includes(issueCategory)
            ? issueCategory
            : 'missing',
        reason: String(reason || '').trim() || 'Added missing route record via Data Fix',
        changes,
        previousRecord: null,
        updatedRecord: createdSerialized,
        performedBy: req.admin,
        ...auditTime
    });

    res.status(201).json({
        success: true,
        message: `Route ${createdSerialized.busId} (${createdSerialized.routeName}) added successfully.`,
        data: {
            record: createdSerialized,
            auditLog: auditEntry
        }
    });
});

/**
 * PUT /api/data-fix/records/:id
 * Validate, confirm, update an existing record, maintain referential integrity,
 * and write a full before/after entry to the audit log.
 */
const fixRecord = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const recordId = req.params.id;
    const {
        reason = '',
        issueCategory = 'manual',
        confirmed = false,
        ...payload
    } = req.body || {};

    if (confirmed !== true) {
        return next(
            new AppError('Explicit administrator confirmation is required before modifying a record.', 400)
        );
    }

    const existingRaw = await findRawRouteById(recordId);
    if (!existingRaw) {
        return next(new AppError('Route record not found', 404));
    }

    const previousSerialized = serializeRoute(existingRaw);

    // Merge incoming fields onto existing record so partial or full edits both validate completely
    const mergedPayload = {
        busId: payload.busId !== undefined ? payload.busId : previousSerialized.busId,
        routeName: payload.routeName !== undefined ? payload.routeName : previousSerialized.routeName,
        busType: payload.busType !== undefined ? payload.busType : previousSerialized.busType,
        status: payload.status !== undefined ? payload.status : previousSerialized.status,
        departureLocation:
            payload.departureLocation !== undefined
                ? payload.departureLocation
                : previousSerialized.departureLocation,
        arrivalLocation:
            payload.arrivalLocation !== undefined
                ? payload.arrivalLocation
                : previousSerialized.arrivalLocation,
        departureTime:
            payload.departureTime !== undefined
                ? payload.departureTime
                : previousSerialized.departureTime,
        arrivalTime:
            payload.arrivalTime !== undefined
                ? payload.arrivalTime
                : previousSerialized.arrivalTime,
        departureDate:
            payload.departureDate !== undefined
                ? payload.departureDate
                : previousSerialized.departureDate,
        price: payload.price !== undefined ? payload.price : previousSerialized.price,
        busImageUrl:
            payload.busImageUrl !== undefined
                ? payload.busImageUrl
                : previousSerialized.busImageUrl
    };

    const existingDateStr = safeDateKey(previousSerialized.departureDate);
    const incomingDateStr = safeDateKey(mergedPayload.departureDate);
    const dateUnchanged = Boolean(existingDateStr && existingDateStr === incomingDateStr);

    const validation = validateRoutePayload(mergedPayload, { allowPastDate: dateUnchanged });
    if (!validation.valid) {
        return res.status(400).json({
            success: false,
            message: 'Validation failed. Please fix all invalid fields before saving.',
            errors: validation.errors
        });
    }

    const conflictErrors = await checkUniquenessAndScheduleConflict(validation.sanitized, recordId);
    if (conflictErrors.length > 0) {
        return res.status(409).json({
            success: false,
            message: conflictErrors[0].message,
            errors: conflictErrors
        });
    }

    const previewNext = serializeRoute({
        ...existingRaw,
        ...validation.sanitized,
        _id: existingRaw._id
    });
    const changes = computeRecordDiff(previousSerialized, previewNext);

    if (changes.length === 0) {
        return next(new AppError('No data changes were detected for this record.', 400));
    }

    // Build update payload; omit untouched historical departureDate so Mongoose schema validators pass cleanly
    const updatePayload = { ...validation.sanitized };
    if (dateUnchanged) {
        delete updatePayload.departureDate;
    }

    const updatedDoc = await Route.findByIdAndUpdate(
        recordId,
        updatePayload,
        { new: true, runValidators: true }
    );

    // Maintain referential integrity if busId changed
    let cascadedUpdates = [];
    const oldBusId = String(previousSerialized.busId || '').trim().toUpperCase();
    const newBusId = validation.sanitized.busId;
    if (oldBusId && newBusId && oldBusId !== newBusId) {
        cascadedUpdates = await cascadeBusIdUpdate(oldBusId, newBusId);
    }

    const updatedSerialized = serializeRoute(updatedDoc);
    const auditTime = getAuditDateTime();

    const auditEntry = await DataFixAuditLog.create({
        action: 'UPDATE',
        collectionName: 'routes',
        recordId: updatedSerialized._id,
        recordLabel: `${updatedSerialized.busId} (${updatedSerialized.routeName})`,
        issueCategory: ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'].includes(issueCategory)
            ? issueCategory
            : 'manual',
        reason:
            String(reason || '').trim() ||
            `Updated ${changes.map((c) => c.field).join(', ')} via Data Fix`,
        changes,
        previousRecord: previousSerialized,
        updatedRecord: updatedSerialized,
        performedBy: req.admin,
        ...auditTime
    });

    res.status(200).json({
        success: true,
        message: `Route ${updatedSerialized.busId} updated successfully (${changes.length} field${changes.length === 1 ? '' : 's'} fixed).`,
        data: {
            record: updatedSerialized,
            changes,
            cascadedUpdates,
            auditLog: auditEntry
        }
    });
});

/**
 * DELETE /api/data-fix/records/:id
 * Safely remove a duplicate or invalid record after confirmation and
 * referential integrity verification, logging the deleted snapshot.
 */
const deleteInvalidRecord = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const recordId = req.params.id;
    const confirmed = req.body?.confirmed === true || req.query?.confirmed === 'true';
    const reason = req.body?.reason || req.query?.reason || '';
    const issueCategory = req.body?.issueCategory || req.query?.issueCategory || 'duplicate';

    if (!confirmed) {
        return next(
            new AppError('Explicit administrator confirmation is required before deleting a record.', 400)
        );
    }

    const existingRaw = await findRawRouteById(recordId);
    if (!existingRaw) {
        return next(new AppError('Route record not found', 404));
    }

    // Protect referential integrity across related collections
    const references = await checkRouteReferences(existingRaw);
    if (references.hasReferences) {
        const refSummary = references.details
            .map((d) => `${d.collection} (${d.count})`)
            .join(', ');
        return res.status(409).json({
            success: false,
            message: `Cannot delete route ${existingRaw.busId}: it is still referenced by ${refSummary}. Reassign or resolve dependent records first to maintain database integrity.`,
            data: { references }
        });
    }

    const previousSerialized = serializeRoute(existingRaw);
    await Route.collection.deleteOne({ _id: existingRaw._id });

    const changes = computeRecordDiff(previousSerialized, null);
    const auditTime = getAuditDateTime();

    const auditEntry = await DataFixAuditLog.create({
        action: 'DELETE',
        collectionName: 'routes',
        recordId: previousSerialized._id,
        recordLabel: `${previousSerialized.busId || 'UNKNOWN'} (${previousSerialized.routeName || 'Unnamed Route'})`,
        issueCategory: ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'].includes(issueCategory)
            ? issueCategory
            : 'duplicate',
        reason: String(reason || '').trim() || 'Removed duplicate or invalid record via Data Fix',
        changes,
        previousRecord: previousSerialized,
        updatedRecord: null,
        performedBy: req.admin,
        ...auditTime
    });

    res.status(200).json({
        success: true,
        message: `Record ${previousSerialized.busId || previousSerialized._id} deleted and logged in audit history.`,
        data: {
            deletedRecord: previousSerialized,
            auditLog: auditEntry
        }
    });
});

/**
 * POST /api/data-fix/bulk-fix
 * Apply confirmed batch corrections to multiple records after pre-validating every record.
 */
const applyBulkFix = catchAsync(async (req, res, next) => {
    ensureDbConnected();
    const { confirmed = false, fixes = [], reason = '' } = req.body || {};

    if (confirmed !== true) {
        return next(
            new AppError('Explicit administrator confirmation is required before applying bulk fixes.', 400)
        );
    }

    if (!Array.isArray(fixes) || fixes.length === 0) {
        return next(new AppError('No fixes were provided in the batch request.', 400));
    }

    if (fixes.length > 100) {
        return next(new AppError('Bulk fix is limited to 100 records per batch.', 400));
    }

    // Group patches by recordId so multiple fixes on one route merge cleanly
    const groupedByRecord = new Map();
    for (const item of fixes) {
        if (!item?.recordId || !item?.patch || typeof item.patch !== 'object') {
            return next(new AppError('Each bulk fix item must include a valid recordId and patch object.', 400));
        }
        const existing = groupedByRecord.get(item.recordId) || {
            recordId: item.recordId,
            patch: {},
            categories: new Set(),
            reasons: []
        };
        Object.assign(existing.patch, item.patch);
        if (item.issueCategory) existing.categories.add(item.issueCategory);
        if (item.reason) existing.reasons.push(item.reason);
        groupedByRecord.set(item.recordId, existing);
    }

    // Phase 1: Pre-validate all target records before writing anything
    const preparedUpdates = [];
    const batchValidationErrors = [];

    for (const entry of groupedByRecord.values()) {
        const existingRaw = await findRawRouteById(entry.recordId);
        if (!existingRaw) {
            batchValidationErrors.push({
                recordId: entry.recordId,
                message: `Record ${entry.recordId} not found`
            });
            continue;
        }

        const prevSerialized = serializeRoute(existingRaw);
        const merged = {
            ...prevSerialized,
            ...entry.patch
        };

        // Allow preserving an existing historical date ONLY if the bulk fix wasn't fixing departureDate
        const isFixingDate = Object.prototype.hasOwnProperty.call(entry.patch, 'departureDate');
        const validation = validateRoutePayload(merged, { allowPastDate: !isFixingDate });

        if (!validation.valid) {
            batchValidationErrors.push({
                recordId: entry.recordId,
                recordLabel: `${prevSerialized.busId} (${prevSerialized.routeName})`,
                errors: validation.errors
            });
            continue;
        }

        const conflicts = await checkUniquenessAndScheduleConflict(
            validation.sanitized,
            entry.recordId
        );
        if (conflicts.length > 0) {
            batchValidationErrors.push({
                recordId: entry.recordId,
                recordLabel: `${prevSerialized.busId} (${prevSerialized.routeName})`,
                errors: conflicts
            });
            continue;
        }

        const previewNext = serializeRoute({
            ...existingRaw,
            ...validation.sanitized,
            _id: existingRaw._id
        });
        const changes = computeRecordDiff(prevSerialized, previewNext);
        if (changes.length === 0) continue;

        preparedUpdates.push({
            recordId: entry.recordId,
            existingRaw,
            prevSerialized,
            sanitized: validation.sanitized,
            changes,
            isFixingDate,
            issueCategory: Array.from(entry.categories)[0] || 'inconsistent',
            reason:
                String(reason || '').trim() ||
                entry.reasons.join('; ') ||
                `Bulk fix applied (${changes.map((c) => c.field).join(', ')})`
        });
    }

    if (batchValidationErrors.length > 0) {
        return res.status(400).json({
            success: false,
            message: `Bulk fix aborted: ${batchValidationErrors.length} record(s) failed validation. No records were modified.`,
            errors: batchValidationErrors
        });
    }

    if (preparedUpdates.length === 0) {
        return next(new AppError('No applicable changes were found for the selected issues.', 400));
    }

    // Phase 2: Execute validated updates & record audit entries
    const results = [];
    for (const item of preparedUpdates) {
        const updatePayload = { ...item.sanitized };
        if (!item.isFixingDate) {
            delete updatePayload.departureDate;
        }
        const updatedDoc = await Route.findByIdAndUpdate(
            item.recordId,
            updatePayload,
            { new: true, runValidators: true }
        );

        const oldBusId = String(item.prevSerialized.busId || '').trim().toUpperCase();
        const newBusId = item.sanitized.busId;
        if (oldBusId && newBusId && oldBusId !== newBusId) {
            await cascadeBusIdUpdate(oldBusId, newBusId);
        }

        const updatedSerialized = serializeRoute(updatedDoc);
        const auditTime = getAuditDateTime();

        const auditEntry = await DataFixAuditLog.create({
            action: 'BULK_FIX',
            collectionName: 'routes',
            recordId: updatedSerialized._id,
            recordLabel: `${updatedSerialized.busId} (${updatedSerialized.routeName})`,
            issueCategory: ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'].includes(item.issueCategory)
                ? item.issueCategory
                : 'inconsistent',
            reason: item.reason,
            changes: item.changes,
            previousRecord: item.prevSerialized,
            updatedRecord: updatedSerialized,
            performedBy: req.admin,
            ...auditTime
        });

        results.push({
            record: updatedSerialized,
            changes: item.changes,
            auditLogId: auditEntry._id
        });
    }

    res.status(200).json({
        success: true,
        message: `Successfully applied bulk data fix to ${results.length} record(s).`,
        data: {
            fixedCount: results.length,
            results
        }
    });
});

/**
 * GET /api/data-fix/audit-logs
 * Retrieve paginated audit history of all data fixes with full filtering.
 */
const getAuditLogs = catchAsync(async (req, res) => {
    ensureDbConnected();
    const {
        action,
        issueCategory,
        adminEmail,
        recordId,
        startDate,
        endDate,
        search,
        page = 1,
        limit = 25
    } = req.query;

    const filter = {};
    if (action && ['CREATE', 'UPDATE', 'DELETE', 'BULK_FIX'].includes(action)) {
        filter.action = action;
    }
    if (
        issueCategory &&
        ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'].includes(
            issueCategory
        )
    ) {
        filter.issueCategory = issueCategory;
    }
    if (adminEmail && String(adminEmail).trim()) {
        filter['performedBy.email'] = String(adminEmail).trim().toLowerCase();
    }
    if (recordId && String(recordId).trim()) {
        filter.recordId = String(recordId).trim();
    }
    if (startDate || endDate) {
        filter.performedDate = {};
        if (startDate && String(startDate).trim()) {
            filter.performedDate.$gte = String(startDate).trim();
        }
        if (endDate && String(endDate).trim()) {
            filter.performedDate.$lte = String(endDate).trim();
        }
    }
    if (search && String(search).trim()) {
        const regex = { $regex: String(search).trim(), $options: 'i' };
        filter.$or = [
            { recordLabel: regex },
            { recordId: regex },
            { reason: regex },
            { 'performedBy.name': regex },
            { 'performedBy.email': regex },
            { 'changes.field': regex }
        ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));
    const skip = (pageNum - 1) * limitNum;

    const [logs, total, stats, distinctAdmins] = await Promise.all([
        DataFixAuditLog.find(filter)
            .sort({ timestamp: -1 })
            .skip(skip)
            .limit(limitNum)
            .lean(),
        DataFixAuditLog.countDocuments(filter),
        DataFixAuditLog.aggregate([
            {
                $group: {
                    _id: '$action',
                    count: { $sum: 1 }
                }
            }
        ]),
        DataFixAuditLog.aggregate([
            {
                $group: {
                    _id: '$performedBy.email',
                    name: { $first: '$performedBy.name' },
                    email: { $first: '$performedBy.email' },
                    adminType: { $first: '$performedBy.adminType' }
                }
            },
            { $sort: { email: 1 } }
        ])
    ]);

    const summary = {
        total: 0,
        CREATE: 0,
        UPDATE: 0,
        DELETE: 0,
        BULK_FIX: 0
    };
    for (const s of stats) {
        summary[s._id] = s.count;
        summary.total += s.count;
    }

    res.status(200).json({
        success: true,
        data: {
            logs,
            summary,
            admins: distinctAdmins.filter((a) => a.email),
            pagination: {
                currentPage: pageNum,
                totalPages: Math.max(1, Math.ceil(total / limitNum)),
                totalLogs: total,
                limit: limitNum
            }
        }
    });
});

module.exports = {
    scanData,
    validateRecord,
    getRecordReferences,
    addMissingRecord,
    fixRecord,
    deleteInvalidRecord,
    applyBulkFix,
    getAuditLogs
};
