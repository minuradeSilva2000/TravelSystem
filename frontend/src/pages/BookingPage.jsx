import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { toast } from 'react-hot-toast';
import {
  AlertCircle,
  Armchair,
  ArrowLeft,
  ArrowRight,
  Bus,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  Mail,
  MapPin,
  MessageSquare,
  Minus,
  Phone,
  Plus,
  Printer,
  ShieldCheck,
  Sparkles,
  Ticket,
  User,
  Users,
} from 'lucide-react';
import { bookingAPI, extractBookingError } from '../services/bookingApi';
import { calculateDuration, formatDate, formatTime } from '../utils/helpers';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^[+\d][\d\s-]{7,18}$/;
const MAX_PASSENGERS_PER_BOOKING = 10;

const getLocalTodayISO = () => {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
};

const resolveDefaultTravelDate = (preferredDate, routeDate) => {
  const today = getLocalTodayISO();
  if (preferredDate && typeof preferredDate === 'string') {
    const clean = preferredDate.includes('T') ? preferredDate.split('T')[0] : preferredDate.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(clean) && clean >= today) {
      return clean;
    }
  }
  if (routeDate) {
    const d = new Date(routeDate);
    if (!Number.isNaN(d.getTime())) {
      const iso = d.toISOString().split('T')[0];
      if (iso >= today) return iso;
    }
  }
  return today;
};

const buildSeatLabels = (totalSeats) => {
  const labels = [];
  for (let i = 1; i <= totalSeats; i++) {
    labels.push(`S${String(i).padStart(2, '0')}`);
  }
  return labels;
};

const formatLKR = (amount) => {
  const num = Number(amount);
  if (Number.isNaN(num)) return 'LKR 0';
  return `LKR ${num.toLocaleString('en-LK', {
    minimumFractionDigits: Number.isInteger(num) ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
};

const getSeatBadgeStyle = (seats) => {
  if (seats <= 0) return 'bg-red-100 text-red-800 border-red-200';
  if (seats <= 5) return 'bg-amber-100 text-amber-800 border-amber-200';
  return 'bg-emerald-100 text-emerald-800 border-emerald-200';
};

const BookingPage = () => {
  const { routeId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const initialStateRoute =
    location.state?.route && location.state.route._id === routeId ? location.state.route : null;
  const preferredSearchDate = location.state?.selectedDate || '';

  const [route, setRoute] = useState(initialStateRoute);
  const [loadingRoute, setLoadingRoute] = useState(!initialStateRoute);
  const [routeError, setRouteError] = useState('');

  const todayISO = useMemo(() => getLocalTodayISO(), []);

  // Form state
  const [formData, setFormData] = useState({
    travelDate: resolveDefaultTravelDate(preferredSearchDate, initialStateRoute?.departureDate),
    numberOfPassengers: 1,
    selectedSeats: [],
    passengerName: '',
    email: '',
    contactNumber: '',
    specialRequests: '',
  });
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Confirmed booking receipt state
  const [confirmedBooking, setConfirmedBooking] = useState(null);

  // Fetch authoritative route details & live available seats / reserved seat numbers from backend
  useEffect(() => {
    let active = true;

    const loadRoute = async () => {
      if (!routeId) {
        setRouteError('No route ID was provided.');
        setLoadingRoute(false);
        return;
      }

      try {
        if (!initialStateRoute) setLoadingRoute(true);
        setRouteError('');
        const res = await bookingAPI.getRouteById(routeId);
        if (!active) return;

        if (res?.success && res.data) {
          setRoute(res.data);
          setFormData((prev) => ({
            ...prev,
            travelDate: resolveDefaultTravelDate(preferredSearchDate, res.data.departureDate),
            selectedSeats: [],
          }));
        } else {
          setRouteError('Selected bus route could not be found.');
        }
      } catch (err) {
        if (!active) return;
        const parsed = extractBookingError(err);
        if (!initialStateRoute) {
          setRouteError(parsed.message || 'Failed to load selected route details.');
        } else {
          toast.error('Showing cached route info — unable to refresh live seat availability.');
        }
      } finally {
        if (active) setLoadingRoute(false);
      }
    };

    setConfirmedBooking(null);
    setFieldErrors({});
    setSubmitError('');
    loadRoute();

    return () => {
      active = false;
    };
  }, [routeId]);

  const totalSeats = typeof route?.totalSeats === 'number' ? route.totalSeats : 40;
  const bookedSeatsCount = typeof route?.bookedSeats === 'number' ? route.bookedSeats : 0;
  const availableSeats =
    typeof route?.availableSeats === 'number'
      ? route.availableSeats
      : Math.max(0, totalSeats - bookedSeatsCount);

  const bookedSeatSet = useMemo(() => {
    const explicit = Array.isArray(route?.bookedSeatNumbers) ? route.bookedSeatNumbers : [];
    const set = new Set(explicit.map((s) => String(s).toUpperCase()));
    // If legacy bookedSeats count exceeds explicit seat labels, mark earliest seats as occupied
    if (set.size < bookedSeatsCount) {
      const allLabels = buildSeatLabels(totalSeats);
      for (const lbl of allLabels) {
        if (set.size >= bookedSeatsCount) break;
        set.add(lbl);
      }
    }
    return set;
  }, [route?.bookedSeatNumbers, bookedSeatsCount, totalSeats]);

  const allSeatLabels = useMemo(() => buildSeatLabels(totalSeats), [totalSeats]);

  // Group seats into rows of 4 (2 left + aisle + 2 right)
  const seatRows = useMemo(() => {
    const rows = [];
    for (let i = 0; i < allSeatLabels.length; i += 4) {
      rows.push(allSeatLabels.slice(i, i + 4));
    }
    return rows;
  }, [allSeatLabels]);

  const isCancelled = String(route?.status || '').toLowerCase() === 'cancelled';
  const isSoldOut = availableSeats <= 0;
  const canBook = Boolean(route && !isCancelled && !isSoldOut);
  const maxSelectableSeats = Math.max(1, Math.min(availableSeats, MAX_PASSENGERS_PER_BOOKING));

  // Keep passenger count bounded when live available seats update
  useEffect(() => {
    if (availableSeats > 0 && formData.numberOfPassengers > maxSelectableSeats) {
      setFormData((prev) => ({
        ...prev,
        numberOfPassengers: maxSelectableSeats,
        selectedSeats: prev.selectedSeats.slice(0, maxSelectableSeats),
      }));
    }
  }, [availableSeats, maxSelectableSeats, formData.numberOfPassengers]);

  const unitPrice = useMemo(() => {
    const p = Number(route?.price);
    return Number.isNaN(p) || p < 0 ? 0 : p;
  }, [route]);

  const totalPrice = useMemo(
    () => Math.round(unitPrice * formData.numberOfPassengers * 100) / 100,
    [unitPrice, formData.numberOfPassengers]
  );

  const duration = useMemo(
    () => (route ? calculateDuration(route.departureTime, route.arrivalTime) : null),
    [route]
  );

  const clearFieldError = (fieldName) => {
    setFieldErrors((prev) => {
      if (!prev[fieldName]) return prev;
      const copy = { ...prev };
      delete copy[fieldName];
      return copy;
    });
  };

  const handleFieldChange = (e) => {
    const { name, value } = e.target;
    if (name === 'numberOfPassengers') {
      const nextCount = Math.min(maxSelectableSeats, Math.max(1, parseInt(value, 10) || 1));
      setFormData((prev) => ({
        ...prev,
        numberOfPassengers: nextCount,
        selectedSeats: prev.selectedSeats.slice(0, nextCount),
      }));
      clearFieldError('numberOfPassengers');
      clearFieldError('selectedSeats');
    } else {
      setFormData((prev) => ({ ...prev, [name]: value }));
      clearFieldError(name);
    }
    setSubmitError('');
  };

  const adjustPassengers = (delta) => {
    setFormData((prev) => {
      const nextCount = Math.min(maxSelectableSeats, Math.max(1, prev.numberOfPassengers + delta));
      return {
        ...prev,
        numberOfPassengers: nextCount,
        selectedSeats: prev.selectedSeats.slice(0, nextCount),
      };
    });
    clearFieldError('numberOfPassengers');
    clearFieldError('selectedSeats');
    setSubmitError('');
  };

  const toggleSeatSelection = (seatLabel) => {
    if (!canBook || submitting || bookedSeatSet.has(seatLabel)) return;

    setFormData((prev) => {
      const exists = prev.selectedSeats.includes(seatLabel);
      if (exists) {
        const updated = prev.selectedSeats.filter((s) => s !== seatLabel);
        return {
          ...prev,
          selectedSeats: updated,
          numberOfPassengers: Math.max(1, updated.length || prev.numberOfPassengers),
        };
      }

      if (prev.selectedSeats.length >= maxSelectableSeats) {
        toast.error(`You can select up to ${maxSelectableSeats} seats per booking.`);
        return prev;
      }

      const updated = [...prev.selectedSeats, seatLabel].sort();
      return {
        ...prev,
        selectedSeats: updated,
        numberOfPassengers: Math.max(prev.numberOfPassengers, updated.length),
      };
    });
    clearFieldError('selectedSeats');
    clearFieldError('numberOfPassengers');
    setSubmitError('');
  };

  const handleAutoAssignSeats = () => {
    if (!canBook || submitting) return;
    const availableList = allSeatLabels.filter((lbl) => !bookedSeatSet.has(lbl));
    const chosen = availableList.slice(0, formData.numberOfPassengers);
    setFormData((prev) => ({ ...prev, selectedSeats: chosen }));
    clearFieldError('selectedSeats');
  };

  const handleClearSeats = () => {
    setFormData((prev) => ({ ...prev, selectedSeats: [] }));
    clearFieldError('selectedSeats');
  };

  const validateForm = () => {
    const errors = {};

    if (!canBook) {
      errors._general = isCancelled
        ? 'This bus route is cancelled and unavailable for booking.'
        : 'Sorry, no seats are available on this route.';
    }

    if (!formData.travelDate) {
      errors.travelDate = 'Departure date is required';
    } else if (formData.travelDate < todayISO) {
      errors.travelDate = 'Departure date cannot be in the past';
    }

    const name = formData.passengerName.trim();
    if (!name) {
      errors.passengerName = 'Passenger full name is required';
    } else if (name.length < 2) {
      errors.passengerName = 'Full name must be at least 2 characters';
    }

    const email = formData.email.trim();
    if (!email) {
      errors.email = 'Email address is required';
    } else if (!EMAIL_REGEX.test(email)) {
      errors.email = 'Please enter a valid email address';
    }

    const phone = formData.contactNumber.trim();
    if (!phone) {
      errors.contactNumber = 'Contact number is required';
    } else if (!PHONE_REGEX.test(phone)) {
      errors.contactNumber = 'Enter a valid phone number (e.g., 0771234567 or +94 77 123 4567)';
    }

    const count = Number(formData.numberOfPassengers);
    if (!Number.isInteger(count) || count < 1) {
      errors.numberOfPassengers = 'Please select at least 1 passenger';
    } else if (count > availableSeats) {
      errors.numberOfPassengers = `Only ${availableSeats} seat${availableSeats === 1 ? '' : 's'} available`;
    } else if (count > MAX_PASSENGERS_PER_BOOKING) {
      errors.numberOfPassengers = `Maximum ${MAX_PASSENGERS_PER_BOOKING} passengers per booking`;
    }

    if (formData.selectedSeats.length > 0 && formData.selectedSeats.length !== count) {
      errors.selectedSeats = `You selected ${formData.selectedSeats.length} seat${
        formData.selectedSeats.length === 1 ? '' : 's'
      }, but passenger count is ${count}. Select ${count} seats or click Auto-Assign.`;
    }

    if (formData.specialRequests.length > 500) {
      errors.specialRequests = 'Special requests cannot exceed 500 characters';
    }

    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleConfirmBooking = async (e) => {
    e.preventDefault();
    setSubmitError('');

    if (!validateForm()) {
      toast.error('Please review the highlighted booking fields.');
      return;
    }

    try {
      setSubmitting(true);
      const res = await bookingAPI.createBooking({
        routeId: route._id,
        travelDate: formData.travelDate,
        passengerName: formData.passengerName.trim(),
        email: formData.email.trim().toLowerCase(),
        contactNumber: formData.contactNumber.trim(),
        numberOfPassengers: Number(formData.numberOfPassengers),
        selectedSeats: formData.selectedSeats,
        specialRequests: formData.specialRequests.trim(),
      });

      if (res?.success && res.data?.booking) {
        const updatedRouteInfo = res.data.route;
        if (updatedRouteInfo) {
          setRoute((prev) => ({
            ...prev,
            totalSeats: updatedRouteInfo.totalSeats,
            bookedSeats: updatedRouteInfo.bookedSeats,
            availableSeats: updatedRouteInfo.availableSeats,
            bookedSeatNumbers: updatedRouteInfo.bookedSeatNumbers || prev?.bookedSeatNumbers || [],
          }));
        }
        setConfirmedBooking(res.data.booking);
        toast.success(res.message || 'Booking confirmed successfully!');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    } catch (error) {
      const parsed = extractBookingError(error);
      setSubmitError(parsed.message);
      toast.error(parsed.message);

      if (parsed.errors.length > 0) {
        const mapped = {};
        for (const err of parsed.errors) {
          mapped[err.field || '_general'] = err.message;
        }
        setFieldErrors(mapped);
      }

      if (parsed.status === 409 && parsed.data) {
        setRoute((prev) =>
          prev
            ? {
                ...prev,
                availableSeats:
                  typeof parsed.data.availableSeats === 'number'
                    ? parsed.data.availableSeats
                    : prev.availableSeats,
                bookedSeats:
                  typeof parsed.data.availableSeats === 'number'
                    ? Math.max(0, totalSeats - parsed.data.availableSeats)
                    : prev.bookedSeats,
                bookedSeatNumbers: Array.isArray(parsed.data.bookedSeatNumbers)
                  ? parsed.data.bookedSeatNumbers
                  : prev.bookedSeatNumbers,
              }
            : prev
        );
        if (Array.isArray(parsed.data.bookedSeatNumbers)) {
          const taken = new Set(parsed.data.bookedSeatNumbers);
          setFormData((prev) => ({
            ...prev,
            selectedSeats: prev.selectedSeats.filter((s) => !taken.has(s)),
          }));
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyReference = async () => {
    if (!confirmedBooking?.bookingReference) return;
    try {
      await navigator.clipboard.writeText(confirmedBooking.bookingReference);
      toast.success('Booking reference copied to clipboard');
    } catch {
      toast.error('Unable to copy reference');
    }
  };

  const handleBookAnother = () => {
    setConfirmedBooking(null);
    setFormData((prev) => ({
      travelDate: prev.travelDate || todayISO,
      numberOfPassengers: 1,
      selectedSeats: [],
      passengerName: '',
      email: '',
      contactNumber: '',
      specialRequests: '',
    }));
    setFieldErrors({});
    setSubmitError('');
  };

  // Loading state
  if (loadingRoute) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="text-center">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Bus className="w-8 h-8 text-blue-600 animate-pulse" />
          </div>
          <p className="text-gray-700 font-medium">Loading route &amp; live seat availability...</p>
        </div>
      </div>
    );
  }

  // Route not found / error state
  if (routeError || !route) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
        <div className="bg-white rounded-2xl shadow-soft-lg border border-gray-100 max-w-md w-full p-8 text-center">
          <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertCircle className="w-7 h-7 text-red-600" />
          </div>
          <h1 className="text-xl font-bold text-gray-900 mb-2">Route Unavailable</h1>
          <p className="text-sm text-gray-600 mb-6">
            {routeError || 'The requested bus route could not be loaded.'}
          </p>
          <button
            type="button"
            onClick={() => navigate('/journey')}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl font-medium hover:bg-blue-700 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Bus Routes
          </button>
        </div>
      </div>
    );
  }

  // Confirmed Booking Receipt Screen
  if (confirmedBooking) {
    return (
      <div className="min-h-screen bg-gray-50 py-10 px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="max-w-3xl mx-auto"
        >
          <div className="bg-white rounded-2xl shadow-soft-lg border border-gray-100 overflow-hidden">
            {/* Success Header */}
            <div className="bg-gradient-to-r from-emerald-600 to-green-600 text-white p-8 text-center">
              <div className="w-16 h-16 rounded-full bg-white/20 flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-9 h-9 text-white" />
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold">Booking Confirmed!</h1>
              <p className="text-emerald-100 mt-1 text-sm sm:text-base">
                Your seat reservation for {confirmedBooking.routeName} has been saved.
              </p>

              {/* Unique Booking Reference Badge */}
              <div className="mt-6 inline-flex items-center gap-3 bg-white/15 backdrop-blur-sm border border-white/25 rounded-xl px-5 py-3">
                <Ticket className="w-5 h-5 text-emerald-100" />
                <div className="text-left">
                  <p className="text-[11px] uppercase tracking-wider text-emerald-100">
                    Booking Reference
                  </p>
                  <p className="text-lg font-mono font-bold tracking-wider">
                    {confirmedBooking.bookingReference}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyReference}
                  className="ml-2 p-2 rounded-lg bg-white/15 hover:bg-white/25 transition-colors"
                  title="Copy booking reference"
                  aria-label="Copy booking reference"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Confirmation Details */}
            <div className="p-6 sm:p-8 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Route Summary */}
                <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Route Information
                  </h2>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Bus ID:</span>
                      <span className="font-semibold text-blue-700">{confirmedBooking.busId}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Route Name:</span>
                      <span className="font-semibold text-gray-900">
                        {confirmedBooking.routeName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">From → To:</span>
                      <span className="font-medium text-gray-900">
                        {confirmedBooking.departureLocation} → {confirmedBooking.arrivalLocation}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Travel Date:</span>
                      <span className="font-medium text-gray-900">
                        {formatDate(confirmedBooking.departureDate)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Departure Time:</span>
                      <span className="font-medium text-gray-900">
                        {formatTime(confirmedBooking.departureTime)}
                        {confirmedBooking.arrivalTime
                          ? ` – ${formatTime(confirmedBooking.arrivalTime)}`
                          : ''}
                      </span>
                    </div>
                    {Array.isArray(confirmedBooking.selectedSeats) &&
                      confirmedBooking.selectedSeats.length > 0 && (
                        <div className="flex justify-between items-center gap-2">
                          <span className="text-gray-500">Assigned Seats:</span>
                          <div className="flex flex-wrap justify-end gap-1">
                            {confirmedBooking.selectedSeats.map((s) => (
                              <span
                                key={s}
                                className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-semibold"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Remaining Seats:</span>
                      <span className="font-semibold text-emerald-700">
                        {availableSeats} of {totalSeats} left
                      </span>
                    </div>
                  </div>
                </div>

                {/* Passenger Summary */}
                <div className="bg-gray-50 rounded-xl p-5 border border-gray-200 space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Passenger &amp; Payment Details
                  </h2>
                  <div className="space-y-2 text-sm">
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Passenger Name:</span>
                      <span className="font-semibold text-gray-900">
                        {confirmedBooking.passengerName}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Email:</span>
                      <span className="font-medium text-gray-900 break-all">
                        {confirmedBooking.email}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Contact:</span>
                      <span className="font-medium text-gray-900">
                        {confirmedBooking.contactNumber}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Passengers:</span>
                      <span className="font-semibold text-gray-900">
                        {confirmedBooking.numberOfPassengers} seat
                        {confirmedBooking.numberOfPassengers === 1 ? '' : 's'}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-gray-500">Fare per Seat:</span>
                      <span className="font-medium text-gray-900">
                        {formatLKR(confirmedBooking.pricePerSeat)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2 pt-2 border-t border-gray-200">
                      <span className="font-semibold text-gray-900">Total Booking Price:</span>
                      <span className="text-lg font-bold text-blue-600">
                        {formatLKR(confirmedBooking.totalPrice)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {confirmedBooking.specialRequests && (
                <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-900">
                  <span className="font-semibold">Special Requests:</span>{' '}
                  {confirmedBooking.specialRequests}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-gray-200">
                <Link
                  to="/journey"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 font-medium text-sm hover:bg-gray-50 transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Back to All Routes
                </Link>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-gray-300 bg-white text-gray-700 font-medium text-sm hover:bg-gray-50 transition-colors"
                  >
                    <Printer className="w-4 h-4" />
                    Print Receipt
                  </button>
                  {availableSeats > 0 && (
                    <button
                      type="button"
                      onClick={handleBookAnother}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 text-white font-medium text-sm hover:bg-blue-700 transition-colors"
                    >
                      Book Another Seat
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Back Link */}
        <div className="flex items-center justify-between">
          <Link
            to="/journey"
            className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-blue-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Bus Routes
          </Link>
          <span className="text-xs font-mono text-gray-500">Bus ID: {route.busId}</span>
        </div>

        {/* Selected Route Hero Banner */}
        <div className="bg-white rounded-2xl shadow-soft-lg border border-gray-100 overflow-hidden">
          <div className="grid grid-cols-1 md:grid-cols-3">
            <div className="relative h-52 md:h-auto">
              <img
                src={route.busImageUrl}
                alt={route.routeName}
                className="w-full h-full object-cover"
                onError={(e) => {
                  e.target.src =
                    'https://images.unsplash.com/photo-1570125909232-eb263c188f7e?w=800&auto=format&fit=crop';
                }}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
              <div className="absolute bottom-3 left-3 flex flex-wrap gap-2">
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-600 text-white">
                  {route.busId}
                </span>
                <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-white/90 text-gray-900">
                  {route.busType || 'AC'}
                </span>
              </div>
            </div>

            <div className="md:col-span-2 p-6 flex flex-col justify-between gap-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">
                    {route.routeName}
                  </h1>
                  <div className="flex flex-wrap items-center gap-2 text-gray-600 mt-1.5 text-sm">
                    <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                      <MapPin className="w-4 h-4 text-blue-600" />
                      {route.departureLocation}
                    </span>
                    <ArrowRight className="w-4 h-4 text-gray-400" />
                    <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                      <MapPin className="w-4 h-4 text-emerald-600" />
                      {route.arrivalLocation}
                    </span>
                  </div>
                </div>

                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold border ${getSeatBadgeStyle(
                    availableSeats
                  )}`}
                >
                  <Users className="w-3.5 h-3.5" />
                  {isSoldOut
                    ? 'Sold Out (0 seats)'
                    : `${availableSeats} of ${totalSeats} seats available`}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-gray-100 text-sm">
                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-600" />
                    Selected Date
                  </p>
                  <p className="font-semibold text-gray-900 mt-0.5">
                    {formatDate(formData.travelDate || route.departureDate)}
                  </p>
                </div>

                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    Departure Time
                  </p>
                  <p className="font-semibold text-gray-900 mt-0.5">
                    {formatTime(route.departureTime)}
                  </p>
                </div>

                <div className="bg-gray-50 rounded-xl p-3">
                  <p className="text-xs text-gray-500 flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    Arrival {duration ? `(${duration})` : ''}
                  </p>
                  <p className="font-semibold text-gray-900 mt-0.5">
                    {formatTime(route.arrivalTime)}
                  </p>
                </div>

                <div className="bg-blue-50 rounded-xl p-3">
                  <p className="text-xs text-blue-700 flex items-center gap-1">
                    <CreditCard className="w-3.5 h-3.5" />
                    Fare / Seat
                  </p>
                  <p className="font-bold text-blue-700 mt-0.5">{formatLKR(unitPrice)}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Main 2-Column Booking Form + Sticky Summary */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Left: Passenger & Seat Form */}
          <form
            onSubmit={handleConfirmBooking}
            noValidate
            className="lg:col-span-2 bg-white rounded-2xl shadow-soft-lg border border-gray-100 p-6 sm:p-8 space-y-6"
          >
            <div>
              <h2 className="text-xl font-bold text-gray-900">
                Trip Date, Seat Selection &amp; Passenger Details
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Complete the required fields below to reserve your seats on {route.busId}.
              </p>
            </div>

            {(submitError || fieldErrors._general || !canBook) && (
              <div
                role="alert"
                className="flex items-start gap-3 p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm"
              >
                <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-semibold">
                    {isCancelled
                      ? 'Route Cancelled'
                      : isSoldOut
                      ? 'No Seats Available'
                      : 'Booking Could Not Be Completed'}
                  </p>
                  <p className="mt-0.5">
                    {submitError ||
                      fieldErrors._general ||
                      (isCancelled
                        ? 'This bus route is currently cancelled.'
                        : 'All seats on this bus have been booked. Please choose another route.')}
                  </p>
                </div>
              </div>
            )}

            {/* Travel Date & Passenger Count Row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Departure Date Selector */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <label
                  htmlFor="booking-date"
                  className="block text-sm font-semibold text-gray-900 mb-1.5"
                >
                  Departure Date *
                </label>
                <div className="relative">
                  <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="booking-date"
                    type="date"
                    name="travelDate"
                    min={todayISO}
                    required
                    value={formData.travelDate}
                    onChange={handleFieldChange}
                    disabled={!canBook || submitting}
                    aria-invalid={Boolean(fieldErrors.travelDate)}
                    className={`w-full pl-9 pr-3 py-2 border rounded-lg text-sm bg-white focus:ring-2 focus:ring-blue-500 ${
                      fieldErrors.travelDate ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                </div>
                {fieldErrors.travelDate && (
                  <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.travelDate}
                  </p>
                )}
              </div>

              {/* Number of Passengers */}
              <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label
                    htmlFor="booking-passengers"
                    className="block text-sm font-semibold text-gray-900"
                  >
                    Number of Passengers *
                  </label>
                  <span className="text-xs text-gray-500">Max {maxSelectableSeats}</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => adjustPassengers(-1)}
                    disabled={!canBook || formData.numberOfPassengers <= 1 || submitting}
                    aria-label="Decrease passengers"
                    className="w-10 h-10 rounded-lg border border-gray-300 bg-white flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <input
                    id="booking-passengers"
                    type="number"
                    name="numberOfPassengers"
                    min={1}
                    max={maxSelectableSeats}
                    value={formData.numberOfPassengers}
                    onChange={handleFieldChange}
                    disabled={!canBook || submitting}
                    aria-invalid={Boolean(fieldErrors.numberOfPassengers)}
                    className="flex-1 h-10 text-center font-bold text-gray-900 border border-gray-300 rounded-lg bg-white focus:ring-2 focus:ring-blue-500"
                  />
                  <button
                    type="button"
                    onClick={() => adjustPassengers(1)}
                    disabled={
                      !canBook || formData.numberOfPassengers >= maxSelectableSeats || submitting
                    }
                    aria-label="Increase passengers"
                    className="w-10 h-10 rounded-lg border border-gray-300 bg-white flex items-center justify-center text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
                {fieldErrors.numberOfPassengers && (
                  <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.numberOfPassengers}
                  </p>
                )}
              </div>
            </div>

            {/* Interactive Bus Seat Selection */}
            <div className="p-5 rounded-xl bg-gray-50 border border-gray-200 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                    <Armchair className="w-4 h-4 text-blue-600" />
                    Seat Selection{' '}
                    <span className="text-xs font-normal text-gray-500">
                      (Choose specific seats or leave blank for auto-assign)
                    </span>
                  </h3>
                  <p className="text-xs text-gray-500 mt-0.5">
                    Selected:{' '}
                    {formData.selectedSeats.length > 0 ? (
                      <strong className="text-blue-700">{formData.selectedSeats.join(', ')}</strong>
                    ) : (
                      <span>Auto-assigned on confirmation</span>
                    )}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoAssignSeats}
                    disabled={!canBook || submitting}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-100 text-blue-700 text-xs font-semibold hover:bg-blue-200 disabled:opacity-40 transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    Auto-Pick {formData.numberOfPassengers}
                  </button>
                  {formData.selectedSeats.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearSeats}
                      disabled={submitting}
                      className="px-2.5 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-600 text-xs font-medium hover:bg-gray-100"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>

              {/* Seat Legend */}
              <div className="flex flex-wrap items-center gap-4 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded border border-emerald-400 bg-white inline-block" />
                  Available ({availableSeats})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-blue-600 inline-block" />
                  Selected ({formData.selectedSeats.length})
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-gray-300 inline-block" />
                  Booked ({bookedSeatSet.size})
                </span>
              </div>

              {/* 2 + Aisle + 2 Bus Cabin Grid */}
              <div className="bg-white rounded-xl border border-gray-200 p-4 max-h-64 overflow-y-auto">
                <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-gray-400 font-semibold pb-2 mb-2 border-b border-gray-100">
                  <span>Window / Aisle</span>
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-600">
                    Front / Driver
                  </span>
                </div>

                <div className="space-y-2">
                  {seatRows.map((row, rowIdx) => (
                    <div
                      key={`row-${rowIdx}`}
                      className="grid grid-cols-5 gap-2 items-center max-w-md mx-auto"
                    >
                      {row.slice(0, 2).map((seatLabel) => {
                        const isTaken = bookedSeatSet.has(seatLabel);
                        const isSelected = formData.selectedSeats.includes(seatLabel);
                        return (
                          <button
                            key={seatLabel}
                            type="button"
                            disabled={!canBook || isTaken || submitting}
                            onClick={() => toggleSeatSelection(seatLabel)}
                            aria-pressed={isSelected}
                            aria-label={`Seat ${seatLabel} ${
                              isTaken ? 'booked' : isSelected ? 'selected' : 'available'
                            }`}
                            className={`h-9 rounded-lg text-xs font-semibold border transition-all ${
                              isTaken
                                ? 'bg-gray-200 border-gray-200 text-gray-400 cursor-not-allowed line-through'
                                : isSelected
                                ? 'bg-blue-600 border-blue-600 text-white shadow-sm scale-[1.03]'
                                : 'bg-white border-emerald-300 text-gray-700 hover:border-blue-500 hover:bg-blue-50'
                            }`}
                          >
                            {seatLabel}
                          </button>
                        );
                      })}

                      <div className="text-center text-[10px] text-gray-300 font-mono">
                        R{rowIdx + 1}
                      </div>

                      {row.slice(2, 4).map((seatLabel) => {
                        const isTaken = bookedSeatSet.has(seatLabel);
                        const isSelected = formData.selectedSeats.includes(seatLabel);
                        return (
                          <button
                            key={seatLabel}
                            type="button"
                            disabled={!canBook || isTaken || submitting}
                            onClick={() => toggleSeatSelection(seatLabel)}
                            aria-pressed={isSelected}
                            aria-label={`Seat ${seatLabel} ${
                              isTaken ? 'booked' : isSelected ? 'selected' : 'available'
                            }`}
                            className={`h-9 rounded-lg text-xs font-semibold border transition-all ${
                              isTaken
                                ? 'bg-gray-200 border-gray-200 text-gray-400 cursor-not-allowed line-through'
                                : isSelected
                                ? 'bg-blue-600 border-blue-600 text-white shadow-sm scale-[1.03]'
                                : 'bg-white border-emerald-300 text-gray-700 hover:border-blue-500 hover:bg-blue-50'
                            }`}
                          >
                            {seatLabel}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              {fieldErrors.selectedSeats && (
                <p className="text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.selectedSeats}
                </p>
              )}
            </div>

            {/* Passenger Full Name */}
            <div>
              <label
                htmlFor="booking-name"
                className="block text-sm font-medium text-gray-700 mb-1.5"
              >
                Passenger Full Name *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  id="booking-name"
                  type="text"
                  name="passengerName"
                  autoComplete="name"
                  required
                  value={formData.passengerName}
                  onChange={handleFieldChange}
                  disabled={!canBook || submitting}
                  aria-invalid={Boolean(fieldErrors.passengerName)}
                  placeholder="Enter your full name"
                  className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 ${
                    fieldErrors.passengerName
                      ? 'border-red-500 bg-red-50/30'
                      : 'border-gray-300 bg-white'
                  }`}
                />
              </div>
              {fieldErrors.passengerName && (
                <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.passengerName}
                </p>
              )}
            </div>

            {/* Email & Contact Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label
                  htmlFor="booking-email"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Email Address *
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="booking-email"
                    type="email"
                    name="email"
                    autoComplete="email"
                    required
                    value={formData.email}
                    onChange={handleFieldChange}
                    disabled={!canBook || submitting}
                    aria-invalid={Boolean(fieldErrors.email)}
                    placeholder="student@example.com"
                    className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 ${
                      fieldErrors.email
                        ? 'border-red-500 bg-red-50/30'
                        : 'border-gray-300 bg-white'
                    }`}
                  />
                </div>
                {fieldErrors.email && (
                  <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.email}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="booking-phone"
                  className="block text-sm font-medium text-gray-700 mb-1.5"
                >
                  Contact Number *
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="booking-phone"
                    type="tel"
                    name="contactNumber"
                    autoComplete="tel"
                    required
                    value={formData.contactNumber}
                    onChange={handleFieldChange}
                    disabled={!canBook || submitting}
                    aria-invalid={Boolean(fieldErrors.contactNumber)}
                    placeholder="e.g., 077 123 4567"
                    className={`w-full pl-10 pr-4 py-2.5 border rounded-xl text-sm focus:ring-2 focus:ring-blue-500 ${
                      fieldErrors.contactNumber
                        ? 'border-red-500 bg-red-50/30'
                        : 'border-gray-300 bg-white'
                    }`}
                  />
                </div>
                {fieldErrors.contactNumber && (
                  <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.contactNumber}
                  </p>
                )}
              </div>
            </div>

            {/* Special Requests (Optional) */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="booking-requests"
                  className="block text-sm font-medium text-gray-700"
                >
                  Special Requests <span className="text-gray-400 font-normal">(Optional)</span>
                </label>
                <span className="text-xs text-gray-400">
                  {formData.specialRequests.length}/500
                </span>
              </div>
              <div className="relative">
                <MessageSquare className="w-4 h-4 text-gray-400 absolute left-3.5 top-3" />
                <textarea
                  id="booking-requests"
                  name="specialRequests"
                  rows={3}
                  maxLength={500}
                  value={formData.specialRequests}
                  onChange={handleFieldChange}
                  disabled={!canBook || submitting}
                  placeholder="Pickup landmark, accessibility assistance, luggage notes..."
                  className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-blue-500 bg-white"
                />
              </div>
              {fieldErrors.specialRequests && (
                <p className="mt-1 text-xs text-red-600 flex items-center gap-1">
                  <AlertCircle className="w-3.5 h-3.5" /> {fieldErrors.specialRequests}
                </p>
              )}
            </div>

            {/* Submit Button */}
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-gray-100">
              <div className="text-sm text-gray-600">
                Total due:{' '}
                <span className="text-xl font-bold text-blue-600">{formatLKR(totalPrice)}</span>
              </div>
              <button
                type="submit"
                disabled={!canBook || submitting}
                className="w-full sm:w-auto px-8 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-blue-700 text-white font-semibold hover:from-blue-700 hover:to-blue-800 shadow-md hover:shadow-lg transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                    Confirming Booking...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-5 h-5" />
                    Confirm Booking
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right: Sticky Booking Summary */}
          <aside className="bg-white rounded-2xl shadow-soft-lg border border-gray-100 p-6 lg:sticky lg:top-24 space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <h2 className="text-lg font-bold text-gray-900">Booking Summary</h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800">
                {route.busId}
              </span>
            </div>

            {/* Route Details */}
            <div className="space-y-3 text-sm">
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Route Name</span>
                <span className="font-semibold text-gray-900 text-right">{route.routeName}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Departure</span>
                <span className="font-medium text-gray-900 text-right">
                  {route.departureLocation}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Destination</span>
                <span className="font-medium text-gray-900 text-right">
                  {route.arrivalLocation}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Departure Date</span>
                <span className="font-medium text-gray-900 text-right">
                  {formatDate(formData.travelDate || route.departureDate)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Departure Time</span>
                <span className="font-medium text-gray-900 text-right">
                  {formatTime(route.departureTime)}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Bus Type</span>
                <span className="font-medium text-gray-900 text-right">{route.busType}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-gray-500">Available Seats</span>
                <span
                  className={`font-semibold text-right ${
                    isSoldOut ? 'text-red-600' : 'text-emerald-700'
                  }`}
                >
                  {availableSeats} seats
                </span>
              </div>
              <div className="flex justify-between items-start gap-2">
                <span className="text-gray-500">Selected Seats</span>
                <div className="flex flex-wrap justify-end gap-1">
                  {formData.selectedSeats.length > 0 ? (
                    formData.selectedSeats.map((s) => (
                      <span
                        key={s}
                        className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-xs font-semibold"
                      >
                        {s}
                      </span>
                    ))
                  ) : (
                    <span className="text-xs text-gray-500">Auto-assigned</span>
                  )}
                </div>
              </div>
            </div>

            {/* Live Passenger Preview */}
            {(formData.passengerName.trim() ||
              formData.email.trim() ||
              formData.contactNumber.trim()) && (
              <div className="pt-4 border-t border-gray-100 space-y-2 text-xs">
                <p className="font-semibold uppercase tracking-wider text-gray-400">
                  Passenger Details
                </p>
                {formData.passengerName.trim() && (
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">Name</span>
                    <span className="font-medium text-gray-900 text-right">
                      {formData.passengerName.trim()}
                    </span>
                  </div>
                )}
                {formData.email.trim() && (
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">Email</span>
                    <span className="font-medium text-gray-900 text-right break-all">
                      {formData.email.trim()}
                    </span>
                  </div>
                )}
                {formData.contactNumber.trim() && (
                  <div className="flex justify-between gap-2">
                    <span className="text-gray-500">Contact</span>
                    <span className="font-medium text-gray-900 text-right">
                      {formData.contactNumber.trim()}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Price Breakdown */}
            <div className="pt-4 border-t border-gray-200 space-y-2 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>
                  {formatLKR(unitPrice)} × {formData.numberOfPassengers} passenger
                  {formData.numberOfPassengers === 1 ? '' : 's'}
                </span>
                <span className="font-medium text-gray-900">{formatLKR(totalPrice)}</span>
              </div>
              <div className="flex justify-between items-center pt-2 border-t border-dashed border-gray-200">
                <span className="text-base font-bold text-gray-900">Total Booking Price</span>
                <span className="text-2xl font-bold text-blue-600">{formatLKR(totalPrice)}</span>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-3 rounded-xl bg-blue-50 text-blue-800 text-xs">
              <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-blue-600" />
              <span>
                Seats are verified in real time and reserved immediately upon confirmation with a
                unique booking reference.
              </span>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default BookingPage;
