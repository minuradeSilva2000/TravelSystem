import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'react-hot-toast';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Database,
  Download,
  Edit3,
  FileCheck2,
  History,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Wrench,
} from 'lucide-react';
import {
  dataFixAPI,
  extractApiError,
  getAdminToken,
  getStoredAdmin,
  saveAdminSession,
  clearAdminSession,
} from '../services/dataFixApi';
import DataFixEditorModal from '../components/DataFixEditorModal';
import DataFixConfirmModal from '../components/DataFixConfirmModal';

const CATEGORY_META = {
  missing: { label: 'Missing', badge: 'bg-purple-100 text-purple-800 border-purple-200' },
  incorrect: { label: 'Incorrect', badge: 'bg-red-100 text-red-800 border-red-200' },
  duplicate: { label: 'Duplicate', badge: 'bg-orange-100 text-orange-800 border-orange-200' },
  inconsistent: { label: 'Inconsistent', badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  integrity: { label: 'Integrity', badge: 'bg-indigo-100 text-indigo-800 border-indigo-200' },
};

const SEVERITY_META = {
  critical: { label: 'Critical', badge: 'bg-red-100 text-red-800' },
  warning: { label: 'Warning', badge: 'bg-yellow-100 text-yellow-800' },
  info: { label: 'Info', badge: 'bg-blue-100 text-blue-800' },
};

const ACTION_BADGE = {
  CREATE: 'bg-emerald-100 text-emerald-800',
  UPDATE: 'bg-blue-100 text-blue-800',
  DELETE: 'bg-red-100 text-red-800',
  BULK_FIX: 'bg-indigo-100 text-indigo-800',
};

const formatValue = (val) => {
  if (val === null || val === undefined || val === '') return '—';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

const formatDateOnly = (val) => {
  if (!val) return '—';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? String(val) : d.toISOString().split('T')[0];
};

const DataFixPage = () => {
  // Admin session verification state
  const [adminUser, setAdminUser] = useState(() => getStoredAdmin());
  const [needsReauth, setNeedsReauth] = useState(() => !getAdminToken());
  const [reauthForm, setReauthForm] = useState({ email: 'admin@gmail.com', password: '' });
  const [reauthLoading, setReauthLoading] = useState(false);
  const [reauthError, setReauthError] = useState('');

  // Main UI state
  const [activeTab, setActiveTab] = useState('issues'); // 'issues' | 'records' | 'audit'
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState('');
  const [scanData, setScanData] = useState({
    summary: null,
    issues: [],
    routes: [],
  });

  // Filters for Issues & Records
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [severityFilter, setSeverityFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedIssueIds, setSelectedIssueIds] = useState([]);

  // Audit Log state
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditAdmins, setAuditAdmins] = useState([]);
  const [auditPagination, setAuditPagination] = useState({
    currentPage: 1,
    totalPages: 1,
    totalLogs: 0,
    limit: 20,
  });
  const [auditSummary, setAuditSummary] = useState({
    total: 0,
    CREATE: 0,
    UPDATE: 0,
    DELETE: 0,
    BULK_FIX: 0,
  });
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditCategoryFilter, setAuditCategoryFilter] = useState('all');
  const [auditAdminFilter, setAuditAdminFilter] = useState('all');
  const [auditStartDate, setAuditStartDate] = useState('');
  const [auditEndDate, setAuditEndDate] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [auditPage, setAuditPage] = useState(1);
  const [expandedAuditId, setExpandedAuditId] = useState(null);

  // Editor Modal state
  const [editorState, setEditorState] = useState({
    isOpen: false,
    mode: 'EDIT',
    record: null,
    issues: [],
    issueCategory: 'manual',
  });

  // Confirm Modal state
  const [confirmState, setConfirmState] = useState({
    isOpen: false,
    mode: 'UPDATE',
    title: '',
    subtitle: '',
    record: null,
    changes: [],
    bulkPreview: [],
    references: null,
    defaultReason: '',
    requireTypeConfirmation: false,
    expectedConfirmText: '',
    pendingAction: null,
  });
  const [isApplyingFix, setIsApplyingFix] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  // Scan database
  const runScan = useCallback(async (showSuccessToast = false) => {
    if (!getAdminToken()) {
      setNeedsReauth(true);
      return;
    }
    try {
      setScanning(true);
      setScanError('');
      const res = await dataFixAPI.scanDatabase();
      if (res.success && res.data) {
        setScanData({
          summary: res.data.summary,
          issues: res.data.issues || [],
          routes: res.data.routes || [],
        });
        setSelectedIssueIds([]);
        if (showSuccessToast) {
          toast.success(res.message || 'Database scan completed');
        }
      }
    } catch (error) {
      const parsed = extractApiError(error);
      if (parsed.status === 401 || parsed.status === 403) {
        clearAdminSession();
        setNeedsReauth(true);
        setReauthError(parsed.message);
      } else {
        setScanError(parsed.message);
        toast.error(parsed.message);
      }
    } finally {
      setScanning(false);
    }
  }, []);

  // Load Audit Logs
  const loadAuditLogs = useCallback(async (pageOverride = null) => {
    if (!getAdminToken()) return;
    try {
      setAuditLoading(true);
      const targetPage = pageOverride ?? auditPage;
      const params = { page: targetPage, limit: 20 };
      if (auditActionFilter !== 'all') params.action = auditActionFilter;
      if (auditCategoryFilter !== 'all') params.issueCategory = auditCategoryFilter;
      if (auditAdminFilter !== 'all') params.adminEmail = auditAdminFilter;
      if (auditStartDate) params.startDate = auditStartDate;
      if (auditEndDate) params.endDate = auditEndDate;
      if (auditSearch.trim()) params.search = auditSearch.trim();

      const res = await dataFixAPI.getAuditLogs(params);
      if (res.success && res.data) {
        setAuditLogs(res.data.logs || []);
        setAuditAdmins(res.data.admins || []);
        setAuditSummary(
          res.data.summary || { total: 0, CREATE: 0, UPDATE: 0, DELETE: 0, BULK_FIX: 0 }
        );
        setAuditPagination(
          res.data.pagination || { currentPage: 1, totalPages: 1, totalLogs: 0, limit: 20 }
        );
      }
    } catch (error) {
      const parsed = extractApiError(error);
      if (parsed.status === 401 || parsed.status === 403) {
        setNeedsReauth(true);
      } else {
        toast.error(`Failed to load audit logs: ${parsed.message}`);
      }
    } finally {
      setAuditLoading(false);
    }
  }, [
    auditPage,
    auditActionFilter,
    auditCategoryFilter,
    auditAdminFilter,
    auditStartDate,
    auditEndDate,
    auditSearch,
  ]);

  // Verify admin session & initial scan on mount
  useEffect(() => {
    const init = async () => {
      const token = getAdminToken();
      if (!token) {
        setNeedsReauth(true);
        return;
      }
      try {
        const me = await dataFixAPI.verifyAdminSession();
        if (me.success && me.data?.admin) {
          setAdminUser(me.data.admin);
          setNeedsReauth(false);
          await runScan(false);
          await loadAuditLogs();
        }
      } catch {
        setNeedsReauth(true);
      }
    };
    init();
  }, [runScan]);

  // Reload audit logs when audit filters change or audit tab selected
  useEffect(() => {
    if (!needsReauth && activeTab === 'audit') {
      loadAuditLogs();
    }
  }, [needsReauth, activeTab, loadAuditLogs]);

  // Inline admin sign-in handler
  const handleReauthSubmit = async (e) => {
    e.preventDefault();
    setReauthError('');
    try {
      setReauthLoading(true);
      const res = await dataFixAPI.adminLogin(reauthForm.email, reauthForm.password);
      if (res.success && res.data?.token) {
        saveAdminSession(res.data.token, res.data.admin);
        setAdminUser(res.data.admin);
        setNeedsReauth(false);
        setReauthForm((prev) => ({ ...prev, password: '' }));
        toast.success(`Signed in as ${res.data.admin.name}`);
        await runScan(true);
        await loadAuditLogs();
      }
    } catch (error) {
      const parsed = extractApiError(error);
      setReauthError(parsed.message);
    } finally {
      setReauthLoading(false);
    }
  };

  // Map issues by recordId for quick lookup
  const issuesByRecordId = useMemo(() => {
    const map = {};
    for (const issue of scanData.issues) {
      if (!map[issue.recordId]) map[issue.recordId] = [];
      map[issue.recordId].push(issue);
    }
    return map;
  }, [scanData.issues]);

  // Filtered issues
  const filteredIssues = useMemo(() => {
    return scanData.issues.filter((issue) => {
      if (categoryFilter !== 'all' && issue.category !== categoryFilter) return false;
      if (severityFilter !== 'all' && issue.severity !== severityFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          issue.recordLabel?.toLowerCase().includes(q) ||
          issue.title?.toLowerCase().includes(q) ||
          issue.description?.toLowerCase().includes(q) ||
          issue.field?.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [scanData.issues, categoryFilter, severityFilter, searchQuery]);

  const autoFixableFiltered = useMemo(
    () => filteredIssues.filter((i) => i.autoFixable),
    [filteredIssues]
  );

  // Filtered all routes records
  const filteredRoutes = useMemo(() => {
    if (!searchQuery.trim()) return scanData.routes;
    const q = searchQuery.toLowerCase();
    return scanData.routes.filter(
      (r) =>
        r.busId?.toLowerCase().includes(q) ||
        r.routeName?.toLowerCase().includes(q) ||
        r.departureLocation?.toLowerCase().includes(q) ||
        r.arrivalLocation?.toLowerCase().includes(q) ||
        r.status?.toLowerCase().includes(q)
    );
  }, [scanData.routes, searchQuery]);

  // Toggle selection for bulk auto-fix
  const toggleSelectIssue = (issueId) => {
    setSelectedIssueIds((prev) =>
      prev.includes(issueId) ? prev.filter((id) => id !== issueId) : [...prev, issueId]
    );
  };

  const toggleSelectAllAutoFixable = () => {
    const allIds = autoFixableFiltered.map((i) => i.id);
    const allSelected = allIds.length > 0 && allIds.every((id) => selectedIssueIds.includes(id));
    if (allSelected) {
      setSelectedIssueIds((prev) => prev.filter((id) => !allIds.includes(id)));
    } else {
      setSelectedIssueIds((prev) => Array.from(new Set([...prev, ...allIds])));
    }
  };

  // Open Editor for fixing a record
  const openEditFixModal = (record, issueCategory = 'manual') => {
    setEditorState({
      isOpen: true,
      mode: 'EDIT',
      record,
      issues: issuesByRecordId[record._id] || [],
      issueCategory,
    });
  };

  // Open Editor for adding a missing record
  const openAddRecordModal = (prefillRecord = null, issueCategory = 'missing') => {
    setEditorState({
      isOpen: true,
      mode: 'CREATE',
      record: prefillRecord,
      issues: [],
      issueCategory,
    });
  };

  // Open Delete Confirmation Modal (with live referential integrity lookup)
  const openDeleteModal = async (record, issue = null) => {
    try {
      const refRes = await dataFixAPI.getRecordReferences(record._id);
      const references = refRes.data?.references || {
        hasReferences: false,
        totalReferences: 0,
        details: [],
      };
      const isCertified = String(record.status || '').toLowerCase() === 'certified';

      setConfirmError('');
      setConfirmState({
        isOpen: true,
        mode: 'DELETE',
        title: `Delete Record ${record.busId || ''}`,
        subtitle: issue?.title || 'Permanently remove duplicate or invalid route record',
        record,
        changes: [],
        bulkPreview: [],
        references,
        defaultReason: issue
          ? `Removed record due to: ${issue.title}`
          : `Removed invalid/duplicate route ${record.busId}`,
        requireTypeConfirmation: isCertified && Boolean(record.busId),
        expectedConfirmText: record.busId || '',
        pendingAction: {
          type: 'DELETE',
          recordId: record._id,
          issueCategory: issue?.category || 'duplicate',
        },
      });
    } catch (error) {
      toast.error(extractApiError(error).message);
    }
  };

  // Triggered when Editor finishes server-side validation -> transitions to Confirmation Modal
  const handleEditorValidated = ({
    mode,
    recordId,
    originalRecord,
    payload,
    changes,
    references,
  }) => {
    setEditorState((prev) => ({ ...prev, isOpen: false }));
    setConfirmError('');

    if (mode === 'CREATE') {
      setConfirmState({
        isOpen: true,
        mode: 'CREATE',
        title: `Add Missing Record (${payload.busId})`,
        subtitle: 'Verify the validated route details before saving to MongoDB',
        record: payload,
        changes: [],
        bulkPreview: [],
        references: null,
        defaultReason: `Added missing route ${payload.busId} (${payload.routeName})`,
        requireTypeConfirmation: false,
        expectedConfirmText: '',
        pendingAction: {
          type: 'CREATE',
          payload,
          issueCategory: editorState.issueCategory || 'missing',
        },
      });
    } else {
      setConfirmState({
        isOpen: true,
        mode: 'UPDATE',
        title: `Confirm Data Fix for ${originalRecord?.busId || payload.busId}`,
        subtitle: 'Review the previous and updated values before saving changes',
        record: originalRecord,
        changes,
        bulkPreview: [],
        references,
        defaultReason: `Corrected ${changes.map((c) => c.field).join(', ')} on ${payload.busId}`,
        requireTypeConfirmation: false,
        expectedConfirmText: '',
        pendingAction: {
          type: 'UPDATE',
          recordId,
          payload,
          issueCategory: editorState.issueCategory || 'manual',
        },
      });
    }
  };

  // Trigger Confirmation Modal for Selected Auto-Fixable Issues
  const openBulkFixConfirm = () => {
    const chosenIssues = scanData.issues.filter(
      (i) => selectedIssueIds.includes(i.id) && i.autoFixable && i.suggestedValue !== null
    );
    if (chosenIssues.length === 0) {
      toast.error('Select at least one auto-fixable issue first.');
      return;
    }

    setConfirmError('');
    setConfirmState({
      isOpen: true,
      mode: 'BULK_FIX',
      title: `Confirm Bulk Data Fix (${chosenIssues.length} Issue${chosenIssues.length === 1 ? '' : 's'})`,
      subtitle: 'All target records will be validated prior to applying changes',
      record: null,
      changes: [],
      bulkPreview: chosenIssues,
      references: null,
      defaultReason: `Applied ${chosenIssues.length} verified data fixes via Bulk Data Fix`,
      requireTypeConfirmation: false,
      expectedConfirmText: '',
      pendingAction: {
        type: 'BULK_FIX',
        issues: chosenIssues,
      },
    });
  };

  // Execute the confirmed action against the backend API
  const executeConfirmedAction = async (reason) => {
    const action = confirmState.pendingAction;
    if (!action) return;

    try {
      setIsApplyingFix(true);
      setConfirmError('');
      let res;

      if (action.type === 'CREATE') {
        res = await dataFixAPI.addMissingRecord({
          ...action.payload,
          confirmed: true,
          reason,
          issueCategory: action.issueCategory,
        });
      } else if (action.type === 'UPDATE') {
        res = await dataFixAPI.fixRecord(action.recordId, {
          ...action.payload,
          confirmed: true,
          reason,
          issueCategory: action.issueCategory,
        });
      } else if (action.type === 'DELETE') {
        res = await dataFixAPI.deleteInvalidRecord(action.recordId, {
          confirmed: true,
          reason,
          issueCategory: action.issueCategory,
        });
      } else if (action.type === 'BULK_FIX') {
        const fixes = action.issues.map((issue) => ({
          recordId: issue.recordId,
          patch: { [issue.field]: issue.suggestedValue },
          issueCategory: issue.category,
          reason: `${issue.title}: ${issue.currentValue} -> ${issue.suggestedValue}`,
        }));
        res = await dataFixAPI.applyBulkFix({
          confirmed: true,
          fixes,
          reason,
        });
      }

      if (res?.success) {
        toast.success(res.message || 'Data fix applied successfully');
        setConfirmState((prev) => ({ ...prev, isOpen: false, pendingAction: null }));
        setAuditPage(1);
        await runScan(false);
        await loadAuditLogs(1);
      }
    } catch (error) {
      const parsed = extractApiError(error);
      setConfirmError(parsed.message);
      toast.error(parsed.message);
    } finally {
      setIsApplyingFix(false);
    }
  };

  // Export Audit Logs to CSV
  const exportAuditCSV = () => {
    if (auditLogs.length === 0) {
      toast.error('No audit logs to export');
      return;
    }
    const headers = [
      'Date',
      'Time',
      'Action',
      'Record',
      'Category',
      'Administrator',
      'Admin Email',
      'Changes',
      'Reason',
    ];
    const rows = auditLogs.map((log) => [
      log.performedDate,
      log.performedTime,
      log.action,
      log.recordLabel,
      log.issueCategory,
      log.performedBy?.name || '',
      log.performedBy?.email || '',
      (log.changes || [])
        .map((c) => `${c.field}: ${formatValue(c.previousValue)} -> ${formatValue(c.updatedValue)}`)
        .join(' | '),
      log.reason || '',
    ]);

    const csv = [
      headers.join(','),
      ...rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-fix-audit-log-${new Date().toISOString().split('T')[0]}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    toast.success('Audit log CSV exported');
  };

  // Export Audit Logs to JSON
  const exportAuditJSON = () => {
    if (auditLogs.length === 0) {
      toast.error('No audit logs to export');
      return;
    }
    const blob = new Blob([JSON.stringify(auditLogs, null, 2)], { type: 'application/json' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `data-fix-audit-log-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.URL.revokeObjectURL(url);
    toast.success('Audit log JSON exported');
  };

  const clearAuditFilters = () => {
    setAuditActionFilter('all');
    setAuditCategoryFilter('all');
    setAuditAdminFilter('all');
    setAuditStartDate('');
    setAuditEndDate('');
    setAuditSearch('');
    setAuditPage(1);
  };

  // Admin Re-authentication Gate
  if (needsReauth) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-soft-lg border border-gray-100 max-w-md w-full overflow-hidden">
          <div className="bg-gradient-to-r from-blue-600 to-indigo-700 p-6 text-white">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-white/15 flex items-center justify-center">
                <Lock className="w-6 h-6" />
              </div>
              <div>
                <h1 className="text-xl font-bold">Administrator Verification</h1>
                <p className="text-sm text-blue-100">
                  Sign in with an authorized admin account to access Data Fix
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleReauthSubmit} className="p-6 space-y-4">
            {reauthError && (
              <div
                role="alert"
                className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm"
              >
                {reauthError}
              </div>
            )}

            <div>
              <label htmlFor="reauth-email" className="block text-sm font-medium text-gray-700 mb-1.5">
                Admin Email
              </label>
              <input
                id="reauth-email"
                type="email"
                required
                value={reauthForm.email}
                onChange={(e) => setReauthForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500"
                placeholder="admin@gmail.com"
              />
            </div>

            <div>
              <label htmlFor="reauth-pwd" className="block text-sm font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <input
                id="reauth-pwd"
                type="password"
                required
                value={reauthForm.password}
                onChange={(e) => setReauthForm((p) => ({ ...p, password: e.target.value }))}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500"
                placeholder="Enter admin password"
              />
            </div>

            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800">
              Authorized admins in database: <strong>admin@gmail.com</strong>,{' '}
              <strong>minura@gmail.com</strong>, <strong>seneth@gmail.com</strong> (Demo password:{' '}
              <code>123456</code>).
            </div>

            <button
              type="submit"
              disabled={reauthLoading}
              className="w-full py-2.5 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
            >
              {reauthLoading ? 'Verifying...' : 'Verify & Open Data Fix'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const summary = scanData.summary;

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Page Header */}
        <div className="bg-white rounded-xl shadow-soft-lg border border-gray-100 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-blue-100 flex items-center justify-center shrink-0">
              <Wrench className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                  Data Fix &amp; Integrity Console
                </h1>
                {adminUser && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-800 border border-emerald-200">
                    <UserCheck className="w-3.5 h-3.5" />
                    {adminUser.name} ({adminUser.email})
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-600 mt-1">
                Detect missing, incorrect, duplicate, and inconsistent MongoDB records, validate
                corrections, and maintain a complete audit trail.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => runScan(true)}
              disabled={scanning}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
              {scanning ? 'Scanning...' : 'Rescan Database'}
            </button>
            <button
              type="button"
              onClick={() => openAddRecordModal(null, 'missing')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              Add Missing Record
            </button>
          </div>
        </div>

        {/* Scan Error Banner */}
        {scanError && (
          <div
            role="alert"
            className="bg-red-50 border border-red-200 text-red-800 rounded-xl p-4 flex items-center justify-between gap-4"
          >
            <div className="flex items-center gap-3 text-sm">
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
              <span>{scanError}</span>
            </div>
            <button
              type="button"
              onClick={() => runScan(true)}
              className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-medium hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        )}

        {/* KPI Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-5 rounded-xl text-white shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-xs uppercase font-semibold tracking-wider">
                  Records Scanned
                </p>
                <p className="text-3xl font-bold mt-1">{summary?.totalRecordsScanned ?? 0}</p>
                <p className="text-xs text-blue-100 mt-1">
                  {summary?.cleanRecords ?? 0} clean · {summary?.affectedRecords ?? 0} with issues
                </p>
              </div>
              <Database className="w-9 h-9 text-blue-200/80" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-red-500 to-rose-600 p-5 rounded-xl text-white shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-red-100 text-xs uppercase font-semibold tracking-wider">
                  Critical Issues
                </p>
                <p className="text-3xl font-bold mt-1">{summary?.bySeverity?.critical ?? 0}</p>
                <p className="text-xs text-red-100 mt-1">
                  Requires review or removal
                </p>
              </div>
              <AlertTriangle className="w-9 h-9 text-red-200/80" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-amber-500 to-orange-500 p-5 rounded-xl text-white shadow-sm">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-amber-100 text-xs uppercase font-semibold tracking-wider">
                  Warnings &amp; Info
                </p>
                <p className="text-3xl font-bold mt-1">
                  {(summary?.bySeverity?.warning ?? 0) + (summary?.bySeverity?.info ?? 0)}
                </p>
                <p className="text-xs text-amber-100 mt-1">
                  {summary?.autoFixableIssues ?? 0} auto-fixable suggestions
                </p>
              </div>
              <Sparkles className="w-9 h-9 text-amber-200/80" />
            </div>
          </div>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className="bg-gradient-to-br from-emerald-500 to-green-600 p-5 rounded-xl text-white shadow-sm text-left hover:brightness-105 transition-all"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-emerald-100 text-xs uppercase font-semibold tracking-wider">
                  Logged Data Fixes
                </p>
                <p className="text-3xl font-bold mt-1">{auditSummary.total}</p>
                <p className="text-xs text-emerald-100 mt-1">
                  {auditSummary.UPDATE + auditSummary.BULK_FIX} edits · {auditSummary.CREATE} adds ·{' '}
                  {auditSummary.DELETE} deletes
                </p>
              </div>
              <History className="w-9 h-9 text-emerald-200/80" />
            </div>
          </button>
        </div>

        {/* Category Breakdown Strip */}
        {summary && (
          <div className="bg-white rounded-xl border border-gray-100 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-gray-500 mr-1">
                Issue Breakdown:
              </span>
              {Object.entries(CATEGORY_META).map(([key, meta]) => {
                const count = summary.byCategory?.[key] ?? 0;
                const active = activeTab === 'issues' && categoryFilter === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setActiveTab('issues');
                      setCategoryFilter(active ? 'all' : key);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all ${
                      active
                        ? 'ring-2 ring-blue-500 ring-offset-1 ' + meta.badge
                        : meta.badge + ' opacity-85 hover:opacity-100'
                    }`}
                  >
                    {meta.label}
                    <span className="px-1.5 py-0.2 rounded-full bg-white/70 text-gray-900">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-gray-500 inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              Last scanned:{' '}
              {summary.scannedAt ? new Date(summary.scannedAt).toLocaleTimeString() : '—'}
            </span>
          </div>
        )}

        {/* Navigation Tabs */}
        <div className="bg-white rounded-xl shadow-soft-lg border border-gray-100 overflow-hidden">
          <div className="border-b border-gray-200 px-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex gap-1" role="tablist" aria-label="Data Fix sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'issues'}
                onClick={() => setActiveTab('issues')}
                className={`px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 ${
                  activeTab === 'issues'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                <AlertTriangle className="w-4 h-4" />
                Detected Issues ({scanData.issues.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'records'}
                onClick={() => setActiveTab('records')}
                className={`px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 ${
                  activeTab === 'records'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                <Database className="w-4 h-4" />
                All Database Records ({scanData.routes.length})
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'audit'}
                onClick={() => setActiveTab('audit')}
                className={`px-4 py-3.5 text-sm font-semibold border-b-2 transition-colors inline-flex items-center gap-2 ${
                  activeTab === 'audit'
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-600 hover:text-gray-900'
                }`}
              >
                <History className="w-4 h-4" />
                Audit Log ({auditSummary.total})
              </button>
            </div>
          </div>

          {/* TAB 1: DETECTED ISSUES */}
          {activeTab === 'issues' && (
            <div className="p-6 space-y-4">
              {/* Filter Bar */}
              <div className="flex flex-wrap items-center gap-3">
                <div className="relative flex-1 min-w-[220px]">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search issues by Bus ID, route, field, or description..."
                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <select
                  aria-label="Filter by issue category"
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Categories</option>
                  <option value="missing">Missing</option>
                  <option value="incorrect">Incorrect</option>
                  <option value="duplicate">Duplicate</option>
                  <option value="inconsistent">Inconsistent</option>
                  <option value="integrity">Integrity</option>
                </select>

                <select
                  aria-label="Filter by severity"
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  className="px-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                >
                  <option value="all">All Severities</option>
                  <option value="critical">Critical</option>
                  <option value="warning">Warning</option>
                  <option value="info">Info</option>
                </select>

                {selectedIssueIds.length > 0 && (
                  <button
                    type="button"
                    onClick={openBulkFixConfirm}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 transition-colors shadow-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    Apply Selected Auto-Fixes ({selectedIssueIds.length})
                  </button>
                )}
              </div>

              {/* Issues Table */}
              {scanning ? (
                <div className="py-16 text-center text-gray-500">
                  <RefreshCw className="w-8 h-8 animate-spin text-blue-600 mx-auto mb-3" />
                  <p className="text-sm">Scanning MongoDB collections for data quality issues...</p>
                </div>
              ) : filteredIssues.length === 0 ? (
                <div className="py-14 text-center">
                  <div className="w-14 h-14 rounded-full bg-emerald-100 flex items-center justify-center mx-auto mb-3">
                    <CheckCircle2 className="w-7 h-7 text-emerald-600" />
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    {scanData.issues.length === 0
                      ? 'Database is Clean & Consistent!'
                      : 'No Issues Match Current Filters'}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1">
                    {scanData.issues.length === 0
                      ? 'All scanned route records passed validation and referential integrity checks.'
                      : 'Try clearing the category, severity, or search filters.'}
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto border border-gray-200 rounded-xl">
                  <table className="min-w-full divide-y divide-gray-200 text-sm">
                    <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                      <tr>
                        <th className="px-4 py-3 text-left w-10">
                          <input
                            type="checkbox"
                            aria-label="Select all auto-fixable issues"
                            disabled={autoFixableFiltered.length === 0}
                            checked={
                              autoFixableFiltered.length > 0 &&
                              autoFixableFiltered.every((i) => selectedIssueIds.includes(i.id))
                            }
                            onChange={toggleSelectAllAutoFixable}
                            className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                          />
                        </th>
                        <th className="px-4 py-3 text-left font-semibold">Record</th>
                        <th className="px-4 py-3 text-left font-semibold">Category / Severity</th>
                        <th className="px-4 py-3 text-left font-semibold">Issue Details</th>
                        <th className="px-4 py-3 text-left font-semibold">Current → Suggested</th>
                        <th className="px-4 py-3 text-right font-semibold">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100 bg-white">
                      {filteredIssues.map((issue) => {
                        const catMeta = CATEGORY_META[issue.category] || {
                          label: issue.category,
                          badge: 'bg-gray-100 text-gray-800 border-gray-200',
                        };
                        const sevMeta = SEVERITY_META[issue.severity] || {
                          label: issue.severity,
                          badge: 'bg-gray-100 text-gray-800',
                        };
                        const isChecked = selectedIssueIds.includes(issue.id);

                        return (
                          <tr key={issue.id} className="hover:bg-gray-50/80 transition-colors">
                            <td className="px-4 py-3.5 align-top">
                              {issue.autoFixable ? (
                                <input
                                  type="checkbox"
                                  aria-label={`Select ${issue.title} on ${issue.recordLabel}`}
                                  checked={isChecked}
                                  onChange={() => toggleSelectIssue(issue.id)}
                                  className="mt-1 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                              ) : (
                                <span
                                  className="text-xs text-gray-300"
                                  title="Requires manual review"
                                >
                                  —
                                </span>
                              )}
                            </td>

                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <div className="font-semibold text-gray-900">{issue.recordLabel}</div>
                              <div className="text-xs text-gray-500 mt-0.5">
                                Field: <code className="bg-gray-100 px-1.5 py-0.5 rounded">{issue.field}</code>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-top whitespace-nowrap">
                              <div className="flex flex-col gap-1 items-start">
                                <span
                                  className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${catMeta.badge}`}
                                >
                                  {catMeta.label}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded-full text-xs font-medium ${sevMeta.badge}`}
                                >
                                  {sevMeta.label}
                                </span>
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-top max-w-sm">
                              <p className="font-semibold text-gray-900">{issue.title}</p>
                              <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                                {issue.description}
                              </p>
                            </td>

                            <td className="px-4 py-3.5 align-top max-w-xs">
                              <div className="space-y-1 text-xs">
                                <div className="px-2 py-1 rounded bg-red-50 text-red-800 break-all">
                                  <span className="font-medium">Now:</span>{' '}
                                  {formatValue(issue.currentValue)}
                                </div>
                                {issue.suggestedValue !== null && (
                                  <div className="px-2 py-1 rounded bg-emerald-50 text-emerald-800 break-all">
                                    <span className="font-medium">Suggested:</span>{' '}
                                    {formatValue(issue.suggestedValue)}
                                  </div>
                                )}
                              </div>
                            </td>

                            <td className="px-4 py-3.5 align-top text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                {issue.actionType === 'CREATE' && issue.prefillRecord ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openAddRecordModal(issue.prefillRecord, 'missing')
                                    }
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Add Return
                                  </button>
                                ) : issue.collection === 'routes' ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        openEditFixModal(issue.record, issue.category)
                                      }
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      Fix
                                    </button>
                                    {(issue.actionType === 'DELETE' ||
                                      issue.category === 'duplicate') && (
                                      <button
                                        type="button"
                                        onClick={() => openDeleteModal(issue.record, issue)}
                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Remove
                                      </button>
                                    )}
                                  </>
                                ) : (
                                  <span className="text-xs text-gray-500">Manual review</span>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: ALL DATABASE RECORDS */}
          {activeTab === 'records' && (
            <div className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="relative flex-1 min-w-[240px] max-w-md">
                  <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search live MongoDB routes..."
                    className="w-full pl-9 pr-3 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  />
                </div>
                <span className="text-xs text-gray-500">
                  Showing {filteredRoutes.length} of {scanData.routes.length} live database records
                </span>
              </div>

              <div className="overflow-x-auto border border-gray-200 rounded-xl">
                <table className="min-w-full divide-y divide-gray-200 text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-4 py-3 text-left font-semibold">Health</th>
                      <th className="px-4 py-3 text-left font-semibold">Bus ID</th>
                      <th className="px-4 py-3 text-left font-semibold">Route Name</th>
                      <th className="px-4 py-3 text-left font-semibold">From → To</th>
                      <th className="px-4 py-3 text-left font-semibold">Schedule</th>
                      <th className="px-4 py-3 text-left font-semibold">Date</th>
                      <th className="px-4 py-3 text-left font-semibold">Status</th>
                      <th className="px-4 py-3 text-left font-semibold">Price</th>
                      <th className="px-4 py-3 text-right font-semibold">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100 bg-white">
                    {filteredRoutes.map((route) => {
                      const recIssues = issuesByRecordId[route._id] || [];
                      const hasCritical = recIssues.some((i) => i.severity === 'critical');
                      return (
                        <tr key={route._id} className="hover:bg-gray-50/80 transition-colors">
                          <td className="px-4 py-3 whitespace-nowrap">
                            {recIssues.length === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                                <ShieldCheck className="w-3.5 h-3.5" /> Clean
                              </span>
                            ) : (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                                  hasCritical
                                    ? 'bg-red-100 text-red-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                <AlertTriangle className="w-3.5 h-3.5" /> {recIssues.length} issue
                                {recIssues.length === 1 ? '' : 's'}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-semibold text-blue-700">
                            {route.busId || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                            {route.routeName || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            {route.departureLocation || '—'} → {route.arrivalLocation || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            {route.departureTime || '—'} – {route.arrivalTime || '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-gray-700">
                            {formatDateOnly(route.departureDate)}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${
                                route.status === 'Certified'
                                  ? 'bg-green-100 text-green-800'
                                  : route.status === 'Pending'
                                  ? 'bg-yellow-100 text-yellow-800'
                                  : 'bg-red-100 text-red-800'
                              }`}
                            >
                              {route.status || '—'}
                            </span>
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap font-medium text-gray-900">
                            {route.price !== null && route.price !== undefined
                              ? `LKR ${route.price}`
                              : '—'}
                          </td>
                          <td className="px-4 py-3 whitespace-nowrap text-right">
                            <div className="inline-flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => openEditFixModal(route, 'manual')}
                                className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 transition-colors"
                                title="Edit / Fix Record"
                                aria-label={`Edit ${route.busId}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDeleteModal(route)}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 transition-colors"
                                title="Delete Record"
                                aria-label={`Delete ${route.busId}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: AUDIT LOG */}
          {activeTab === 'audit' && (
            <div className="p-6 space-y-5">
              {/* Audit Action Summary Pills */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                  <p className="text-xs text-gray-500 font-medium">Total Audit Entries</p>
                  <p className="text-xl font-bold text-gray-900 mt-0.5">{auditSummary.total}</p>
                </div>
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-xs text-blue-700 font-medium">Updates</p>
                  <p className="text-xl font-bold text-blue-900 mt-0.5">{auditSummary.UPDATE}</p>
                </div>
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200">
                  <p className="text-xs text-indigo-700 font-medium">Bulk Fixes</p>
                  <p className="text-xl font-bold text-indigo-900 mt-0.5">{auditSummary.BULK_FIX}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-xs text-emerald-700 font-medium">Additions</p>
                  <p className="text-xl font-bold text-emerald-900 mt-0.5">{auditSummary.CREATE}</p>
                </div>
                <div className="p-3 rounded-xl bg-red-50 border border-red-200">
                  <p className="text-xs text-red-700 font-medium">Deletions</p>
                  <p className="text-xl font-bold text-red-900 mt-0.5">{auditSummary.DELETE}</p>
                </div>
              </div>

              {/* Audit Filters & Export Toolbar */}
              <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => {
                        setAuditSearch(e.target.value);
                        setAuditPage(1);
                      }}
                      placeholder="Search by Bus ID, record, admin name/email, field, or reason..."
                      className="w-full pl-9 pr-3 py-2 border border-gray-300 bg-white rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  <select
                    aria-label="Filter audit logs by action"
                    value={auditActionFilter}
                    onChange={(e) => {
                      setAuditActionFilter(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Actions</option>
                    <option value="UPDATE">UPDATE</option>
                    <option value="BULK_FIX">BULK_FIX</option>
                    <option value="CREATE">CREATE</option>
                    <option value="DELETE">DELETE</option>
                  </select>

                  <select
                    aria-label="Filter audit logs by issue category"
                    value={auditCategoryFilter}
                    onChange={(e) => {
                      setAuditCategoryFilter(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Categories</option>
                    <option value="missing">Missing</option>
                    <option value="incorrect">Incorrect</option>
                    <option value="duplicate">Duplicate</option>
                    <option value="inconsistent">Inconsistent</option>
                    <option value="integrity">Integrity</option>
                    <option value="manual">Manual</option>
                  </select>

                  <select
                    aria-label="Filter audit logs by administrator"
                    value={auditAdminFilter}
                    onChange={(e) => {
                      setAuditAdminFilter(e.target.value);
                      setAuditPage(1);
                    }}
                    className="px-3 py-2 border border-gray-300 bg-white rounded-lg text-sm focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="all">All Administrators</option>
                    {auditAdmins.map((admin) => (
                      <option key={admin.email} value={admin.email}>
                        {admin.name} ({admin.email})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
                    <label htmlFor="audit-start-date" className="font-medium">
                      From:
                    </label>
                    <input
                      id="audit-start-date"
                      type="date"
                      value={auditStartDate}
                      onChange={(e) => {
                        setAuditStartDate(e.target.value);
                        setAuditPage(1);
                      }}
                      className="px-2.5 py-1.5 border border-gray-300 bg-white rounded-lg text-xs"
                    />
                    <label htmlFor="audit-end-date" className="font-medium ml-1">
                      To:
                    </label>
                    <input
                      id="audit-end-date"
                      type="date"
                      value={auditEndDate}
                      onChange={(e) => {
                        setAuditEndDate(e.target.value);
                        setAuditPage(1);
                      }}
                      className="px-2.5 py-1.5 border border-gray-300 bg-white rounded-lg text-xs"
                    />
                    {(auditActionFilter !== 'all' ||
                      auditCategoryFilter !== 'all' ||
                      auditAdminFilter !== 'all' ||
                      auditStartDate ||
                      auditEndDate ||
                      auditSearch) && (
                      <button
                        type="button"
                        onClick={clearAuditFilters}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 hover:bg-gray-100 font-medium"
                      >
                        Clear Filters
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => loadAuditLogs()}
                      disabled={auditLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-700 text-xs font-medium hover:bg-gray-100 transition-colors"
                    >
                      <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
                      Refresh
                    </button>
                    <button
                      type="button"
                      onClick={exportAuditCSV}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export CSV
                    </button>
                    <button
                      type="button"
                      onClick={exportAuditJSON}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-medium hover:bg-blue-700 transition-colors"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export JSON
                    </button>
                  </div>
                </div>
              </div>

              {/* Always-Visible Structured Audit Log Table */}
              {auditLoading ? (
                <div className="py-12 text-center text-gray-500">
                  <RefreshCw className="w-6 h-6 animate-spin text-blue-600 mx-auto mb-2" />
                  <p className="text-sm">Loading audit trail...</p>
                </div>
              ) : auditLogs.length === 0 ? (
                <div className="py-14 text-center border border-dashed border-gray-300 rounded-xl bg-gray-50/50">
                  <FileCheck2 className="w-10 h-10 text-gray-400 mx-auto mb-2" />
                  <h3 className="text-base font-semibold text-gray-800">
                    {auditSummary.total === 0
                      ? 'No Data Fixes Logged Yet'
                      : 'No Audit Entries Match Your Filters'}
                  </h3>
                  <p className="text-sm text-gray-500 mt-1 max-w-md mx-auto">
                    {auditSummary.total === 0
                      ? 'Apply a fix in "Detected Issues", add a missing record, or edit/delete a route in "All Database Records" to see real-time before/after audit entries here.'
                      : 'Try clearing the date, action, administrator, or search filters.'}
                  </p>
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto border border-gray-200 rounded-xl">
                    <table className="min-w-full divide-y divide-gray-200 text-sm">
                      <thead className="bg-gray-50 text-xs uppercase text-gray-500">
                        <tr>
                          <th className="px-4 py-3 text-left font-semibold">Date &amp; Time</th>
                          <th className="px-4 py-3 text-left font-semibold">Action</th>
                          <th className="px-4 py-3 text-left font-semibold">Modified Record</th>
                          <th className="px-4 py-3 text-left font-semibold">
                            Field Changes (Previous → Updated)
                          </th>
                          <th className="px-4 py-3 text-left font-semibold">Administrator</th>
                          <th className="px-4 py-3 text-right font-semibold">Snapshot</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-gray-100 bg-white">
                        {auditLogs.map((log) => {
                          const isExpanded = expandedAuditId === log._id;
                          return (
                            <React.Fragment key={log._id}>
                              <tr className="hover:bg-gray-50/70 transition-colors align-top">
                                {/* Date & Time */}
                                <td className="px-4 py-3.5 whitespace-nowrap font-mono text-xs">
                                  <div className="font-semibold text-gray-900">
                                    {log.performedDate}
                                  </div>
                                  <div className="text-gray-500 mt-0.5">{log.performedTime}</div>
                                </td>

                                {/* Action & Category */}
                                <td className="px-4 py-3.5 whitespace-nowrap">
                                  <div className="flex flex-col items-start gap-1">
                                    <span
                                      className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                        ACTION_BADGE[log.action] || 'bg-gray-100 text-gray-800'
                                      }`}
                                    >
                                      {log.action}
                                    </span>
                                    <span className="text-xs text-gray-500 capitalize">
                                      {log.issueCategory || 'manual'}
                                    </span>
                                  </div>
                                </td>

                                {/* Modified Record */}
                                <td className="px-4 py-3.5 max-w-[220px]">
                                  <div className="font-semibold text-gray-900">
                                    {log.recordLabel}
                                  </div>
                                  <div className="text-xs text-gray-500 mt-0.5 font-mono truncate">
                                    {log.collectionName} #{String(log.recordId || '').slice(-8)}
                                  </div>
                                  {log.reason && (
                                    <div className="text-xs text-gray-600 mt-1 italic">
                                      {log.reason}
                                    </div>
                                  )}
                                </td>

                                {/* Inline Previous -> Updated Value Changes */}
                                <td className="px-4 py-3.5 min-w-[280px] max-w-md">
                                  {log.changes && log.changes.length > 0 ? (
                                    <div className="space-y-1.5">
                                      {log.changes.slice(0, 4).map((c, idx) => (
                                        <div
                                          key={`${c.field}-${idx}`}
                                          className="flex flex-wrap items-center gap-1.5 text-xs"
                                        >
                                          <span className="font-semibold text-gray-700 bg-gray-100 px-1.5 py-0.5 rounded">
                                            {c.field}
                                          </span>
                                          <span className="text-red-700 bg-red-50 px-1.5 py-0.5 rounded break-all">
                                            {formatValue(c.previousValue)}
                                          </span>
                                          <ArrowRight className="w-3 h-3 text-gray-400 shrink-0" />
                                          <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-medium break-all">
                                            {formatValue(c.updatedValue)}
                                          </span>
                                        </div>
                                      ))}
                                      {log.changes.length > 4 && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setExpandedAuditId(isExpanded ? null : log._id)
                                          }
                                          className="text-xs text-blue-600 hover:underline font-medium"
                                        >
                                          + {log.changes.length - 4} more field change(s)
                                        </button>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-xs text-gray-400">No field diff</span>
                                  )}
                                </td>

                                {/* Administrator */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-xs">
                                  <div className="font-semibold text-gray-900">
                                    {log.performedBy?.name || 'Administrator'}
                                  </div>
                                  <div className="text-gray-500">{log.performedBy?.email}</div>
                                  <div className="text-gray-400 capitalize mt-0.5">
                                    {log.performedBy?.adminType || 'general'}
                                  </div>
                                </td>

                                {/* Expand Full Snapshot */}
                                <td className="px-4 py-3.5 whitespace-nowrap text-right">
                                  <button
                                    type="button"
                                    onClick={() => setExpandedAuditId(isExpanded ? null : log._id)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-100 transition-colors"
                                  >
                                    {isExpanded ? (
                                      <>
                                        Hide <ChevronUp className="w-3.5 h-3.5" />
                                      </>
                                    ) : (
                                      <>
                                        Details <ChevronDown className="w-3.5 h-3.5" />
                                      </>
                                    )}
                                  </button>
                                </td>
                              </tr>

                              {/* Expanded Full Diff + Record Metadata Row */}
                              {isExpanded && (
                                <tr className="bg-gray-50/90">
                                  <td colSpan={6} className="px-5 py-4">
                                    <div className="space-y-3">
                                      <div className="flex flex-wrap gap-4 text-xs text-gray-600">
                                        <span>
                                          <strong>Full Record ID:</strong>{' '}
                                          <code className="bg-white px-1.5 py-0.5 rounded border">
                                            {log.recordId}
                                          </code>
                                        </span>
                                        <span>
                                          <strong>ISO Timestamp:</strong>{' '}
                                          <code className="bg-white px-1.5 py-0.5 rounded border">
                                            {log.timestamp}
                                          </code>
                                        </span>
                                        <span>
                                          <strong>Admin ID:</strong>{' '}
                                          <code className="bg-white px-1.5 py-0.5 rounded border">
                                            {log.performedBy?.adminId || '—'}
                                          </code>
                                        </span>
                                      </div>

                                      {log.changes && log.changes.length > 0 && (
                                        <div className="border border-gray-200 rounded-lg overflow-hidden bg-white">
                                          <table className="w-full text-xs">
                                            <thead className="bg-gray-100 text-gray-600 uppercase">
                                              <tr>
                                                <th className="px-3 py-2 text-left font-semibold">
                                                  Field
                                                </th>
                                                <th className="px-3 py-2 text-left font-semibold">
                                                  Previous Value
                                                </th>
                                                <th className="px-2 py-2 w-6"></th>
                                                <th className="px-3 py-2 text-left font-semibold">
                                                  Updated Value
                                                </th>
                                              </tr>
                                            </thead>
                                            <tbody className="divide-y divide-gray-100">
                                              {log.changes.map((c, idx) => (
                                                <tr key={`${c.field}-full-${idx}`}>
                                                  <td className="px-3 py-2 font-medium text-gray-800">
                                                    {c.field}
                                                  </td>
                                                  <td className="px-3 py-2 text-red-700 bg-red-50/40 break-all">
                                                    {formatValue(c.previousValue)}
                                                  </td>
                                                  <td className="px-2 py-2 text-center text-gray-400">
                                                    <ArrowRight className="w-3.5 h-3.5 inline" />
                                                  </td>
                                                  <td className="px-3 py-2 text-emerald-700 bg-emerald-50/40 font-medium break-all">
                                                    {formatValue(c.updatedValue)}
                                                  </td>
                                                </tr>
                                              ))}
                                            </tbody>
                                          </table>
                                        </div>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer */}
                  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-gray-600 pt-1">
                    <span>
                      Showing page <strong>{auditPagination.currentPage}</strong> of{' '}
                      <strong>{auditPagination.totalPages}</strong> ({auditPagination.totalLogs}{' '}
                      matching entry{auditPagination.totalLogs === 1 ? '' : 's'})
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={auditPagination.currentPage <= 1 || auditLoading}
                        onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                        className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Previous
                      </button>
                      <button
                        type="button"
                        disabled={
                          auditPagination.currentPage >= auditPagination.totalPages || auditLoading
                        }
                        onClick={() =>
                          setAuditPage((p) => Math.min(auditPagination.totalPages, p + 1))
                        }
                        className="px-3 py-1.5 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Record Editor Modal (Add Missing / Fix Existing) */}
      <DataFixEditorModal
        isOpen={editorState.isOpen}
        mode={editorState.mode}
        initialRecord={editorState.record}
        recordIssues={editorState.issues}
        nextSuggestedBusId={summary?.nextSuggestedBusId || 'BUS021'}
        onClose={() => setEditorState((prev) => ({ ...prev, isOpen: false }))}
        onValidatedForConfirm={handleEditorValidated}
      />

      {/* Confirmation Modal (Required before all writes/deletes/bulk fixes) */}
      <DataFixConfirmModal
        isOpen={confirmState.isOpen}
        mode={confirmState.mode}
        title={confirmState.title}
        subtitle={confirmState.subtitle}
        record={confirmState.record}
        changes={confirmState.changes}
        bulkPreview={confirmState.bulkPreview}
        references={confirmState.references}
        defaultReason={confirmState.defaultReason}
        requireTypeConfirmation={confirmState.requireTypeConfirmation}
        expectedConfirmText={confirmState.expectedConfirmText}
        errorMessage={confirmError}
        isSubmitting={isApplyingFix}
        onCancel={() => {
          setConfirmError('');
          setConfirmState((prev) => ({ ...prev, isOpen: false, pendingAction: null }));
        }}
        onConfirm={executeConfirmedAction}
      />
    </div>
  );
};

export default DataFixPage;
