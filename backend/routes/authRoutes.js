const express = require('express');
const { adminLogin, requireAdmin, getCurrentAdmin } = require('../middleware/adminAuth');

const router = express.Router();

// POST /api/auth/admin-login - Authenticate administrator and issue session token
router.post('/admin-login', adminLogin);

// GET /api/auth/me - Verify current admin session
router.get('/me', requireAdmin, getCurrentAdmin);

module.exports = router;
