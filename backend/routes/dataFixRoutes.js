const express = require('express');
const { requireAdmin } = require('../middleware/adminAuth');
const {
    scanData,
    validateRecord,
    getRecordReferences,
    addMissingRecord,
    fixRecord,
    deleteInvalidRecord,
    applyBulkFix,
    getAuditLogs
} = require('../controllers/dataFixController');

const router = express.Router();

// Protect every Data Fix endpoint with verified administrator authentication
router.use(requireAdmin);

// Read-only database scan for incorrect, missing, duplicate, inconsistent & integrity issues
router.get('/scan', scanData);

// Dry-run record validation and change preview
router.post('/validate', validateRecord);

// Check referential integrity dependencies for a specific record
router.get('/records/:id/references', getRecordReferences);

// Add missing validated record (requires confirmation)
router.post('/records', addMissingRecord);

// Update / correct existing record (requires confirmation)
router.put('/records/:id', fixRecord);

// Remove duplicate or invalid record (requires confirmation & referential integrity check)
router.delete('/records/:id', deleteInvalidRecord);

// Apply confirmed bulk fixes to selected auto-fixable issues
router.post('/bulk-fix', applyBulkFix);

// View full audit log of all data fixes
router.get('/audit-logs', getAuditLogs);

module.exports = router;
