const mongoose = require('mongoose');

const fieldChangeSchema = new mongoose.Schema(
    {
        field: {
            type: String,
            required: true,
            trim: true
        },
        previousValue: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        updatedValue: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    { _id: false }
);

const dataFixAuditLogSchema = new mongoose.Schema(
    {
        action: {
            type: String,
            enum: ['CREATE', 'UPDATE', 'DELETE', 'BULK_FIX'],
            required: true
        },
        collectionName: {
            type: String,
            required: true,
            default: 'routes',
            trim: true
        },
        recordId: {
            type: String,
            required: true,
            trim: true
        },
        recordLabel: {
            type: String,
            required: true,
            trim: true
        },
        issueCategory: {
            type: String,
            enum: ['missing', 'incorrect', 'duplicate', 'inconsistent', 'integrity', 'manual'],
            default: 'manual'
        },
        reason: {
            type: String,
            trim: true,
            default: ''
        },
        changes: {
            type: [fieldChangeSchema],
            default: []
        },
        previousRecord: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        updatedRecord: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },
        performedBy: {
            adminId: { type: String, default: '' },
            name: { type: String, required: true, trim: true },
            email: { type: String, required: true, trim: true },
            role: { type: String, default: 'admin', trim: true },
            adminType: { type: String, default: 'general', trim: true }
        },
        performedDate: {
            type: String,
            required: true
        },
        performedTime: {
            type: String,
            required: true
        },
        timestamp: {
            type: Date,
            default: Date.now,
            index: true
        }
    },
    {
        timestamps: true
    }
);

dataFixAuditLogSchema.index({ action: 1, timestamp: -1 });
dataFixAuditLogSchema.index({ recordId: 1, timestamp: -1 });
dataFixAuditLogSchema.index({ 'performedBy.email': 1, timestamp: -1 });

module.exports = mongoose.model('DataFixAuditLog', dataFixAuditLogSchema);
