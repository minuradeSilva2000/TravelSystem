import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Sparkles,
  Wrench,
  PlusCircle,
  X,
  Calendar,
} from 'lucide-react';
import { dataFixAPI, extractApiError } from '../services/dataFixApi';

const ALLOWED_BUS_TYPES = ['AC', 'Non-AC', 'Luxury', 'Normal'];
const ALLOWED_STATUSES = ['Certified', 'Pending', 'Cancelled'];
const TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const BUS_ID_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,19}$/;

const toDateInputValue = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().split('T')[0];
};

const getTodayISO = () => new Date().toISOString().split('T')[0];

const DataFixEditorModal = ({
  isOpen,
  mode = 'EDIT', // 'EDIT' | 'CREATE'
  initialRecord = null,
  recordIssues = [],
  nextSuggestedBusId = 'BUS021',
  onClose,
  onValidatedForConfirm,
}) => {
  const dialogRef = useRef(null);
  const [formData, setFormData] = useState({
    busId: '',
    routeName: '',
    busType: 'AC',
    status: 'Certified',
    departureLocation: '',
    arrivalLocation: '',
    departureTime: '06:00',
    arrivalTime: '07:30',
    departureDate: getTodayISO(),
    price: '',
    busImageUrl: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [serverBannerError, setServerBannerError] = useState('');
  const [isValidating, setIsValidating] = useState(false);

  const issuesByField = useMemo(() => {
    const map = {};
    for (const issue of recordIssues || []) {
      if (!map[issue.field]) map[issue.field] = [];
      map[issue.field].push(issue);
    }
    return map;
  }, [recordIssues]);

  useEffect(() => {
    if (!isOpen) return;
    setFieldErrors({});
    setServerBannerError('');

    if (mode === 'EDIT' && initialRecord) {
      setFormData({
        busId: initialRecord.busId ?? '',
        routeName: initialRecord.routeName ?? '',
        busType: initialRecord.busType ?? 'AC',
        status: initialRecord.status ?? 'Certified',
        departureLocation: initialRecord.departureLocation ?? '',
        arrivalLocation: initialRecord.arrivalLocation ?? '',
        departureTime: String(initialRecord.departureTime ?? '').trim(),
        arrivalTime: String(initialRecord.arrivalTime ?? '').trim(),
        departureDate: toDateInputValue(initialRecord.departureDate),
        price:
          initialRecord.price !== null && initialRecord.price !== undefined
            ? String(initialRecord.price)
            : '',
        busImageUrl: initialRecord.busImageUrl ?? '',
      });
    } else if (mode === 'CREATE') {
      setFormData({
        busId: initialRecord?.busId || nextSuggestedBusId || 'BUS021',
        routeName: initialRecord?.routeName || '',
        busType: initialRecord?.busType || 'AC',
        status: initialRecord?.status || 'Certified',
        departureLocation: initialRecord?.departureLocation || '',
        arrivalLocation: initialRecord?.arrivalLocation || '',
        departureTime: initialRecord?.departureTime || '06:00',
        arrivalTime: initialRecord?.arrivalTime || '07:30',
        departureDate: toDateInputValue(initialRecord?.departureDate) || getTodayISO(),
        price:
          initialRecord?.price !== null && initialRecord?.price !== undefined
            ? String(initialRecord.price)
            : '1500',
        busImageUrl: initialRecord?.busImageUrl || '',
      });
    }
  }, [isOpen, mode, initialRecord, nextSuggestedBusId]);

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

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setFieldErrors((prev) => {
      if (!prev[name]) return prev;
      const copy = { ...prev };
      delete copy[name];
      return copy;
    });
    setServerBannerError('');
  };

  const applySuggestedValue = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: String(value) }));
    setFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy[field];
      return copy;
    });
  };

  const applyAllSuggestions = () => {
    setFormData((prev) => {
      const updated = { ...prev };
      for (const issue of recordIssues || []) {
        if (issue.autoFixable && issue.suggestedValue !== null && issue.suggestedValue !== undefined) {
          if (Object.prototype.hasOwnProperty.call(updated, issue.field)) {
            updated[issue.field] = String(issue.suggestedValue);
          }
        }
      }
      if (updated.departureLocation && updated.arrivalLocation) {
        const canonical = `${updated.departureLocation.trim()} - ${updated.arrivalLocation.trim()}`;
        if (!updated.routeName || issuesByField.routeName) {
          updated.routeName = canonical;
        }
      }
      return updated;
    });
    setFieldErrors({});
  };

  const validateClientSide = () => {
    const errs = {};
    const busId = formData.busId.trim().toUpperCase();
    if (!busId) errs.busId = 'Bus ID is required';
    else if (!BUS_ID_REGEX.test(busId))
      errs.busId = 'Bus ID must be 3–20 uppercase alphanumeric characters (e.g., BUS001)';

    if (!formData.routeName.trim()) errs.routeName = 'Route name is required';
    if (!ALLOWED_BUS_TYPES.includes(formData.busType))
      errs.busType = `Bus type must be one of: ${ALLOWED_BUS_TYPES.join(', ')}`;
    if (!ALLOWED_STATUSES.includes(formData.status))
      errs.status = `Status must be one of: ${ALLOWED_STATUSES.join(', ')}`;

    if (!formData.departureLocation.trim())
      errs.departureLocation = 'Departure location is required';
    if (!formData.arrivalLocation.trim())
      errs.arrivalLocation = 'Arrival location is required';
    if (
      formData.departureLocation.trim() &&
      formData.arrivalLocation.trim() &&
      formData.departureLocation.trim().toLowerCase() ===
        formData.arrivalLocation.trim().toLowerCase()
    ) {
      errs.arrivalLocation = 'Arrival location must differ from departure location';
    }

    if (!TIME_REGEX.test(formData.departureTime.trim()))
      errs.departureTime = 'Departure time must be in 24-hour HH:MM format';
    if (!TIME_REGEX.test(formData.arrivalTime.trim()))
      errs.arrivalTime = 'Arrival time must be in 24-hour HH:MM format';
    if (
      TIME_REGEX.test(formData.departureTime.trim()) &&
      TIME_REGEX.test(formData.arrivalTime.trim()) &&
      formData.departureTime.trim() === formData.arrivalTime.trim()
    ) {
      errs.arrivalTime = 'Arrival time must be after departure time';
    }

    const originalDateStr = mode === 'EDIT' ? toDateInputValue(initialRecord?.departureDate) : '';
    const dateWasUnchanged = mode === 'EDIT' && originalDateStr && formData.departureDate === originalDateStr;

    if (!formData.departureDate) {
      errs.departureDate = 'Departure date is required';
    } else if (!dateWasUnchanged && formData.departureDate < getTodayISO()) {
      errs.departureDate = 'Departure date cannot be in the past';
    }

    const numPrice = Number(formData.price);
    if (formData.price === '' || Number.isNaN(numPrice) || numPrice <= 0) {
      errs.price = 'Price must be a valid number greater than 0 LKR';
    }

    if (!formData.busImageUrl.trim()) {
      errs.busImageUrl = 'Bus image URL is required';
    } else {
      try {
        const u = new URL(formData.busImageUrl.trim());
        if (!['http:', 'https:'].includes(u.protocol)) {
          errs.busImageUrl = 'URL must start with http:// or https://';
        } else if (u.hostname.toLowerCase().includes('example.com')) {
          errs.busImageUrl = 'Placeholder URLs (example.com) are not allowed';
        }
      } catch {
        errs.busImageUrl = 'Please enter a valid URL';
      }
    }

    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setServerBannerError('');

    if (!validateClientSide()) return;

    try {
      setIsValidating(true);
      const payload = {
        ...formData,
        busId: formData.busId.trim().toUpperCase(),
        routeName: formData.routeName.trim().replace(/\s+/g, ' '),
        departureLocation: formData.departureLocation.trim().replace(/\s+/g, ' '),
        arrivalLocation: formData.arrivalLocation.trim().replace(/\s+/g, ' '),
        departureTime: formData.departureTime.trim(),
        arrivalTime: formData.arrivalTime.trim(),
        price: Number(formData.price),
        busImageUrl: formData.busImageUrl.trim(),
      };

      const validationRes = await dataFixAPI.validateRecord(
        mode === 'EDIT' ? initialRecord?._id : null,
        payload
      );

      if (!validationRes.valid) {
        const mappedErrors = {};
        for (const err of validationRes.errors || []) {
          mappedErrors[err.field || '_general'] = err.message;
        }
        setFieldErrors(mappedErrors);
        setServerBannerError(
          validationRes.errors?.[0]?.message || 'Validation failed on the server.'
        );
        return;
      }

      if (mode === 'EDIT' && (!validationRes.data?.changes || validationRes.data.changes.length === 0)) {
        setServerBannerError('No changes detected. Modify at least one field before saving.');
        return;
      }

      onValidatedForConfirm({
        mode,
        recordId: initialRecord?._id || null,
        originalRecord: initialRecord,
        payload,
        changes: validationRes.data?.changes || [],
        references: validationRes.data?.references || null,
      });
    } catch (error) {
      const parsed = extractApiError(error);
      setServerBannerError(parsed.message);
      if (parsed.errors.length > 0) {
        const mapped = {};
        for (const err of parsed.errors) {
          mapped[err.field || '_general'] = err.message;
        }
        setFieldErrors(mapped);
      }
    } finally {
      setIsValidating(false);
    }
  };

  const renderIssueHint = (field) => {
    const fieldIssues = issuesByField[field];
    if (!fieldIssues || fieldIssues.length === 0) return null;
    const issue = fieldIssues[0];
    return (
      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs bg-amber-50 border border-amber-200 text-amber-900 px-2.5 py-1.5 rounded-lg">
        <span>{issue.title}</span>
        {issue.autoFixable && issue.suggestedValue !== null && (
          <button
            type="button"
            onClick={() => applySuggestedValue(field, issue.suggestedValue)}
            className="shrink-0 font-semibold text-blue-700 hover:text-blue-900 underline"
          >
            Use &ldquo;{String(issue.suggestedValue)}&rdquo;
          </button>
        )}
      </div>
    );
  };

  const hasAutoFixSuggestions = (recordIssues || []).some((i) => i.autoFixable);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        if (!isValidating) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isValidating) onClose();
      }}
      aria-labelledby="datafix-editor-title"
      className="p-0 rounded-2xl shadow-2xl max-w-4xl w-full bg-white backdrop:bg-black/55 backdrop:backdrop-blur-sm overflow-hidden"
    >
      {/* Header */}
      <div
        className={`bg-gradient-to-r ${
          mode === 'CREATE' ? 'from-emerald-600 to-green-700' : 'from-blue-600 to-indigo-700'
        } text-white px-6 py-5`}
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center">
              {mode === 'CREATE' ? (
                <PlusCircle className="w-5 h-5" />
              ) : (
                <Wrench className="w-5 h-5" />
              )}
            </div>
            <div>
              <h2 id="datafix-editor-title" className="text-xl font-bold">
                {mode === 'CREATE'
                  ? 'Add Missing Route Record'
                  : `Fix Record: ${initialRecord?.busId || 'Route'}`}
              </h2>
              <p className="text-sm text-white/85">
                {mode === 'CREATE'
                  ? 'All fields are strictly validated before saving and logged in the audit trail'
                  : 'Review flagged issues, apply corrections, and verify before saving'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close editor dialog"
            className="text-white/80 hover:text-white p-1.5 rounded-lg hover:bg-white/10 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Form */}
      <form onSubmit={handleSubmit} noValidate className="p-6 max-h-[78vh] overflow-y-auto space-y-5">
        {serverBannerError && (
          <div
            role="alert"
            className="flex items-center gap-2.5 p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
          >
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            <span>{serverBannerError}</span>
          </div>
        )}

        {mode === 'EDIT' && hasAutoFixSuggestions && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-xl bg-blue-50 border border-blue-200">
            <div className="flex items-center gap-2 text-sm text-blue-900">
              <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                <strong>Suggested auto-fixes available</strong> for this record. Apply them to the form and inspect before confirming.
              </span>
            </div>
            <button
              type="button"
              onClick={applyAllSuggestions}
              className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold hover:bg-blue-700 transition-colors"
            >
              Apply All Suggestions
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Bus ID */}
          <div>
            <label htmlFor="df-busId" className="block text-sm font-medium text-gray-700 mb-1.5">
              Bus ID *
            </label>
            <input
              id="df-busId"
              type="text"
              name="busId"
              value={formData.busId}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.busId)}
              placeholder="e.g., BUS021"
              className={`w-full px-3.5 py-2 border rounded-lg text-sm uppercase focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.busId
                  ? 'border-red-500 bg-red-50/30'
                  : issuesByField.busId
                  ? 'border-amber-400 bg-amber-50/20'
                  : 'border-gray-300'
              }`}
            />
            {fieldErrors.busId && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.busId}
              </p>
            )}
            {renderIssueHint('busId')}
          </div>

          {/* Route Name */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="df-routeName" className="block text-sm font-medium text-gray-700">
                Route Name *
              </label>
              {formData.departureLocation.trim() && formData.arrivalLocation.trim() && (
                <button
                  type="button"
                  onClick={() =>
                    applySuggestedValue(
                      'routeName',
                      `${formData.departureLocation.trim()} - ${formData.arrivalLocation.trim()}`
                    )
                  }
                  className="text-xs text-blue-600 hover:underline"
                >
                  Auto-format from locations
                </button>
              )}
            </div>
            <input
              id="df-routeName"
              type="text"
              name="routeName"
              value={formData.routeName}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.routeName)}
              placeholder="e.g., Rajagiriya - SLIIT"
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.routeName
                  ? 'border-red-500 bg-red-50/30'
                  : issuesByField.routeName
                  ? 'border-amber-400 bg-amber-50/20'
                  : 'border-gray-300'
              }`}
            />
            {fieldErrors.routeName && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.routeName}
              </p>
            )}
            {renderIssueHint('routeName')}
          </div>

          {/* Departure Location */}
          <div>
            <label htmlFor="df-depLoc" className="block text-sm font-medium text-gray-700 mb-1.5">
              Departure Location *
            </label>
            <input
              id="df-depLoc"
              type="text"
              name="departureLocation"
              value={formData.departureLocation}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.departureLocation)}
              placeholder="e.g., Pannipitiya"
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.departureLocation ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            />
            {fieldErrors.departureLocation && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.departureLocation}
              </p>
            )}
            {renderIssueHint('departureLocation')}
          </div>

          {/* Arrival Location */}
          <div>
            <label htmlFor="df-arrLoc" className="block text-sm font-medium text-gray-700 mb-1.5">
              Arrival Location *
            </label>
            <input
              id="df-arrLoc"
              type="text"
              name="arrivalLocation"
              value={formData.arrivalLocation}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.arrivalLocation)}
              placeholder="e.g., SLIIT"
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.arrivalLocation ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            />
            {fieldErrors.arrivalLocation && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.arrivalLocation}
              </p>
            )}
            {renderIssueHint('arrivalLocation')}
          </div>

          {/* Departure Time */}
          <div>
            <label htmlFor="df-depTime" className="block text-sm font-medium text-gray-700 mb-1.5">
              Departure Time (24h HH:MM) *
            </label>
            <input
              id="df-depTime"
              type="time"
              name="departureTime"
              value={formData.departureTime}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.departureTime)}
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.departureTime ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            />
            {fieldErrors.departureTime && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.departureTime}
              </p>
            )}
            {renderIssueHint('departureTime')}
          </div>

          {/* Arrival Time */}
          <div>
            <label htmlFor="df-arrTime" className="block text-sm font-medium text-gray-700 mb-1.5">
              Arrival Time (24h HH:MM) *
            </label>
            <input
              id="df-arrTime"
              type="time"
              name="arrivalTime"
              value={formData.arrivalTime}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.arrivalTime)}
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.arrivalTime ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            />
            {fieldErrors.arrivalTime && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.arrivalTime}
              </p>
            )}
            {renderIssueHint('arrivalTime')}
          </div>

          {/* Bus Type */}
          <div>
            <label htmlFor="df-busType" className="block text-sm font-medium text-gray-700 mb-1.5">
              Bus Type *
            </label>
            <select
              id="df-busType"
              name="busType"
              value={formData.busType}
              onChange={handleChange}
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.busType ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            >
              {ALLOWED_BUS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
            {fieldErrors.busType && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.busType}
              </p>
            )}
            {renderIssueHint('busType')}
          </div>

          {/* Status */}
          <div>
            <label htmlFor="df-status" className="block text-sm font-medium text-gray-700 mb-1.5">
              Status *
            </label>
            <select
              id="df-status"
              name="status"
              value={formData.status}
              onChange={handleChange}
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.status ? 'border-red-500 bg-red-50/30' : 'border-gray-300'
              }`}
            >
              {ALLOWED_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            {fieldErrors.status && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.status}
              </p>
            )}
            {renderIssueHint('status')}
          </div>

          {/* Departure Date */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="df-depDate" className="block text-sm font-medium text-gray-700">
                Departure Date *
              </label>
              <button
                type="button"
                onClick={() => applySuggestedValue('departureDate', getTodayISO())}
                className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1"
              >
                <Calendar className="w-3 h-3" /> Set Today ({getTodayISO()})
              </button>
            </div>
            <input
              id="df-depDate"
              type="date"
              name="departureDate"
              value={formData.departureDate}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.departureDate)}
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.departureDate
                  ? 'border-red-500 bg-red-50/30'
                  : issuesByField.departureDate
                  ? 'border-amber-400 bg-amber-50/20'
                  : 'border-gray-300'
              }`}
            />
            {fieldErrors.departureDate && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.departureDate}
              </p>
            )}
            {renderIssueHint('departureDate')}
          </div>

          {/* Price */}
          <div>
            <label htmlFor="df-price" className="block text-sm font-medium text-gray-700 mb-1.5">
              Price (LKR) *
            </label>
            <input
              id="df-price"
              type="number"
              name="price"
              value={formData.price}
              onChange={handleChange}
              min="1"
              step="1"
              aria-invalid={Boolean(fieldErrors.price)}
              placeholder="e.g., 1500"
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.price
                  ? 'border-red-500 bg-red-50/30'
                  : issuesByField.price
                  ? 'border-amber-400 bg-amber-50/20'
                  : 'border-gray-300'
              }`}
            />
            {fieldErrors.price && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.price}
              </p>
            )}
            {renderIssueHint('price')}
          </div>

          {/* Bus Image URL */}
          <div className="md:col-span-2">
            <label htmlFor="df-imageUrl" className="block text-sm font-medium text-gray-700 mb-1.5">
              Bus Image URL *
            </label>
            <input
              id="df-imageUrl"
              type="url"
              name="busImageUrl"
              value={formData.busImageUrl}
              onChange={handleChange}
              aria-invalid={Boolean(fieldErrors.busImageUrl)}
              placeholder="https://..."
              className={`w-full px-3.5 py-2 border rounded-lg text-sm focus:ring-2 focus:ring-blue-500 ${
                fieldErrors.busImageUrl
                  ? 'border-red-500 bg-red-50/30'
                  : issuesByField.busImageUrl
                  ? 'border-amber-400 bg-amber-50/20'
                  : 'border-gray-300'
              }`}
            />
            {fieldErrors.busImageUrl && (
              <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.busImageUrl}
              </p>
            )}
            {renderIssueHint('busImageUrl')}
          </div>
        </div>

        {/* Footer Buttons */}
        <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
          <button
            type="button"
            onClick={onClose}
            disabled={isValidating}
            className="px-4 py-2 rounded-lg border border-gray-300 text-gray-700 text-sm font-medium hover:bg-gray-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={isValidating}
            className={`px-5 py-2 rounded-lg text-white text-sm font-medium flex items-center gap-2 transition-colors disabled:opacity-50 ${
              mode === 'CREATE'
                ? 'bg-emerald-600 hover:bg-emerald-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {isValidating ? (
              <>
                <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                Validating...
              </>
            ) : (
              <>
                <Check className="w-4 h-4" />
                {mode === 'CREATE' ? 'Validate & Review New Record' : 'Validate & Review Fix'}
              </>
            )}
          </button>
        </div>
      </form>
    </dialog>
  );
};

export default DataFixEditorModal;
