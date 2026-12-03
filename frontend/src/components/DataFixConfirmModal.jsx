import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ShieldAlert,
  Trash2,
  X,
  ArrowRight,
  Database,
} from 'lucide-react';

const formatDisplayValue = (val) => {
  if (val === null || val === undefined || val === '') return '— (empty)';
  if (typeof val === 'object') return JSON.stringify(val);
  return String(val);
};

/**
 * Accessible native <dialog>-backed confirmation modal for Data Fix operations
 * (UPDATE, DELETE, CREATE, BULK_FIX).
 */
const DataFixConfirmModal = ({
  isOpen,
  mode = 'UPDATE', // 'UPDATE' | 'DELETE' | 'CREATE' | 'BULK_FIX'
  title,
  subtitle,
  record = null,
  changes = [],
  bulkPreview = [],
  references = null,
  defaultReason = '',
  requireTypeConfirmation = false,
  expectedConfirmText = '',
  errorMessage = '',
  isSubmitting = false,
  onCancel,
  onConfirm,
}) => {
  const dialogRef = useRef(null);
  const [reason, setReason] = useState(defaultReason);
  const [typedConfirm, setTypedConfirm] = useState('');

  useEffect(() => {
    setReason(defaultReason || '');
    setTypedConfirm('');
  }, [isOpen, defaultReason]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const isDelete = mode === 'DELETE';
  const isImportantRecord =
    record &&
    (String(record.status || '').toLowerCase() === 'certified' ||
      changes.some((c) => ['busId', 'price', 'status', 'departureTime'].includes(c.field)));

  const hasBlockingReferences = Boolean(isDelete && references?.hasReferences);
  const confirmTextMatches =
    !requireTypeConfirmation ||
    typedConfirm.trim().toUpperCase() === String(expectedConfirmText || '').trim().toUpperCase();

  const canConfirm = !isSubmitting && !hasBlockingReferences && confirmTextMatches;

  const headerClasses = isDelete
    ? 'from-red-600 to-red-700'
    : mode === 'CREATE'
    ? 'from-green-600 to-emerald-700'
    : 'from-blue-600 to-indigo-700';

  const handleBackdropClick = (e) => {
    if (e.target === dialogRef.current && !isSubmitting) {
      onCancel();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        if (!isSubmitting) onCancel();
      }}
      onClick={handleBackdropClick}
      aria-labelledby="datafix-confirm-title"
      className="p-0 rounded-2xl shadow-2xl max-w-2xl w-full bg-white backdrop:bg-black/60 backdrop:backdrop-blur-sm overflow-hidden"
    >
      {/* Header */}
      <div className={`bg-gradient-to-r ${headerClasses} text-white px-6 py-5`}>
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              {isDelete ? (
                <Trash2 className="w-5 h-5 text-white" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-white" />
              )}
            </div>
            <div>
              <h2 id="datafix-confirm-title" className="text-xl font-bold">
                {title || 'Confirm Data Fix Action'}
              </h2>
              {subtitle && <p className="text-sm text-white/85 mt-0.5">{subtitle}</p>}
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Close confirmation dialog"
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-6 max-h-[70vh] overflow-y-auto space-y-5">
        {/* Inline Error Banner (visible inside top-layer <dialog>) */}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm"
          >
            <AlertTriangle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to Save Fix</p>
              <p className="mt-0.5 text-red-800">{errorMessage}</p>
            </div>
          </div>
        )}

        {/* Important Record Warning */}
        {isImportantRecord && (
          <div className="flex items-start gap-3 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Important Production Record</p>
              <p className="mt-0.5 text-amber-800">
                {isDelete
                  ? `Record ${record.busId} is currently marked as "${record.status}". Permanently deleting it will remove it from active routes.`
                  : `You are modifying critical fields on ${record.busId} (${record.status}). Every field change will be recorded in the Data Fix Audit Log.`}
              </p>
            </div>
          </div>
        )}

        {/* Referential Integrity Status */}
        {references && (
          <div
            className={`flex items-start gap-3 p-3.5 rounded-xl border text-sm ${
              hasBlockingReferences
                ? 'bg-red-50 border-red-200 text-red-900'
                : references.hasReferences
                ? 'bg-blue-50 border-blue-200 text-blue-900'
                : 'bg-green-50 border-green-200 text-green-900'
            }`}
          >
            <Database className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">
                {hasBlockingReferences
                  ? 'Deletion Blocked — Dependent Records Found'
                  : references.hasReferences
                  ? 'Related Collections Detected'
                  : 'Referential Integrity Verified'}
              </p>
              <p className="mt-0.5">
                {references.hasReferences
                  ? `Referenced by: ${references.details
                      .map((d) => `${d.collection} (${d.count})`)
                      .join(', ')}. ${
                      hasBlockingReferences
                        ? 'Resolve dependent records before deleting.'
                        : 'Bus ID references will remain synchronized.'
                    }`
                  : 'No conflicting references in bookings, bus passes, seats, or buses collections.'}
              </p>
            </div>
          </div>
        )}

        {/* Record Summary for Delete / Create */}
        {record && (isDelete || mode === 'CREATE') && (
          <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-3">
              {isDelete ? 'Record to be Deleted' : 'New Record Summary'}
            </h3>
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Bus ID:</dt>
                <dd className="font-semibold text-gray-900">{record.busId || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Route Name:</dt>
                <dd className="font-semibold text-gray-900">{record.routeName || '—'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Corridor:</dt>
                <dd className="font-medium text-gray-800">
                  {record.departureLocation || '—'} → {record.arrivalLocation || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Schedule:</dt>
                <dd className="font-medium text-gray-800">
                  {record.departureTime || '—'} – {record.arrivalTime || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Type / Status:</dt>
                <dd className="font-medium text-gray-800">
                  {record.busType || '—'} / {record.status || '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-gray-500">Price:</dt>
                <dd className="font-medium text-gray-800">
                  {record.price !== null && record.price !== undefined ? `LKR ${record.price}` : '—'}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {/* Diff Table for Single Record Update */}
        {mode === 'UPDATE' && changes.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
              Planned Field Changes ({changes.length})
            </h3>
            <div className="border border-gray-200 rounded-xl overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
                  <tr>
                    <th className="px-4 py-2.5 text-left font-semibold">Field</th>
                    <th className="px-4 py-2.5 text-left font-semibold">Previous Value</th>
                    <th className="px-2 py-2.5 text-center w-6"></th>
                    <th className="px-4 py-2.5 text-left font-semibold">Updated Value</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {changes.map((c) => (
                    <tr key={c.field} className="bg-white">
                      <td className="px-4 py-2.5 font-medium text-gray-800">{c.field}</td>
                      <td className="px-4 py-2.5 text-red-700 bg-red-50/50 break-all">
                        {formatDisplayValue(c.previousValue)}
                      </td>
                      <td className="px-2 py-2.5 text-center text-gray-400">
                        <ArrowRight className="w-4 h-4 inline" />
                      </td>
                      <td className="px-4 py-2.5 text-green-700 bg-green-50/50 font-medium break-all">
                        {formatDisplayValue(c.updatedValue)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Preview List for Bulk Fix */}
        {mode === 'BULK_FIX' && bulkPreview.length > 0 && (
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mb-2">
              Changes to Apply ({bulkPreview.length} issue{bulkPreview.length === 1 ? '' : 's'})
            </h3>
            <div className="border border-gray-200 rounded-xl max-h-56 overflow-y-auto divide-y divide-gray-100">
              {bulkPreview.map((item) => (
                <div key={item.id} className="px-4 py-2.5 text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold text-gray-900">{item.recordLabel}</span>
                    <span className="ml-2 text-xs px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                      {item.field}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-red-700 bg-red-50 px-2 py-0.5 rounded">
                      {formatDisplayValue(item.currentValue)}
                    </span>
                    <ArrowRight className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                    <span className="text-green-700 bg-green-50 px-2 py-0.5 rounded font-medium">
                      {formatDisplayValue(item.suggestedValue)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reason / Audit Note */}
        <div>
          <label
            htmlFor="datafix-audit-reason"
            className="block text-sm font-medium text-gray-700 mb-1.5"
          >
            Audit Log Reason / Note
          </label>
          <input
            id="datafix-audit-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Describe why this data fix is being performed..."
            className="w-full px-3.5 py-2 border border-gray-300 rounded-lg text-sm focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            disabled={isSubmitting}
          />
        </div>

        {/* Typed Confirmation for Important Deletes */}
        {requireTypeConfirmation && expectedConfirmText && !hasBlockingReferences && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200">
            <label
              htmlFor="datafix-typed-confirm"
              className="block text-sm font-medium text-red-900 mb-1.5"
            >
              Type <span className="font-mono font-bold px-1.5 py-0.5 bg-white rounded border border-red-200">{expectedConfirmText}</span> to confirm permanent deletion:
            </label>
            <input
              id="datafix-typed-confirm"
              type="text"
              value={typedConfirm}
              onChange={(e) => setTypedConfirm(e.target.value)}
              placeholder={`Enter ${expectedConfirmText}`}
              className="w-full px-3.5 py-2 border border-red-300 rounded-lg text-sm bg-white focus:ring-2 focus:ring-red-500 focus:border-red-500"
              disabled={isSubmitting}
              autoComplete="off"
            />
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex items-center justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={isSubmitting}
          className="px-4 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 text-sm font-medium hover:bg-gray-100 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => onConfirm(reason.trim())}
          disabled={!canConfirm}
          className={`px-5 py-2 rounded-lg text-white text-sm font-medium flex items-center gap-2 transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
            isDelete
              ? 'bg-red-600 hover:bg-red-700'
              : mode === 'CREATE'
              ? 'bg-green-600 hover:bg-green-700'
              : 'bg-blue-600 hover:bg-blue-700'
          }`}
        >
          {isSubmitting ? (
            <>
              <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              Applying...
            </>
          ) : isDelete ? (
            <>
              <Trash2 className="w-4 h-4" />
              Confirm Delete
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Confirm & Save Fix
            </>
          )}
        </button>
      </div>
    </dialog>
  );
};

export default DataFixConfirmModal;
