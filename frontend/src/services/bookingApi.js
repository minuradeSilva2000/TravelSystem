import axios from 'axios';

const bookingClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '/api',
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractBookingError(error) {
  const resData = error?.response?.data;
  if (resData) {
    return {
      status: error.response.status,
      message: resData.message || 'Booking request failed',
      errors: Array.isArray(resData.errors) ? resData.errors : [],
      data: resData.data || null,
    };
  }
  return {
    status: 0,
    message: error?.message || 'Unable to connect to the booking server. Please try again.',
    errors: [],
    data: null,
  };
}

export const bookingAPI = {
  async getRouteById(routeId) {
    const res = await bookingClient.get(`/routes/${routeId}`);
    return res.data;
  },

  async createBooking(payload) {
    const res = await bookingClient.post('/bookings', payload);
    return res.data;
  },

  async getBookingByReference(reference) {
    const res = await bookingClient.get(`/bookings/${reference}`);
    return res.data;
  },

  async getBookingsByRoute(routeId) {
    const res = await bookingClient.get(`/bookings/route/${routeId}`);
    return res.data;
  },
};

export default bookingAPI;
