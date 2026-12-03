import axios from 'axios'
import localRoutesData from '../data/localRoutes.json'

// Axios instance eka create karanna base configuration tihina
const api = axios.create({
  baseURL: '/api', // Use relative URL for Vite proxy
  timeout: 30000, // Request timeout - 30 seconds (increased from 10)
  headers: {
    'Content-Type': 'application/json', // JSON content type
  },
})

// Request interceptor - every request ekata headers add karanna
api.interceptors.request.use(
  (config) => {
    // Console eka log karanna request details
    if (config?.method && config?.url) {
      console.log(`API Request: ${config.method.toUpperCase()} ${config.url}`)
    }
    return config
  },
  (error) => {
    // Request error handle karanna
    console.error('Request Error:', error?.message || 'Unknown request error')
    return Promise.reject(error)
  }
)

// Response interceptor
api.interceptors.response.use(
  (response) => {
    console.log('API Response:', response.config.url, response.status)
    return response
  },
  (error) => {
    console.error('Response error:', error)
    // Return empty response instead of error to prevent crashes
    return Promise.resolve({
      data: {
        success: false,
        message: 'Using local fallback data'
      }
    })
  }
)

// Mock API methods that return empty responses (all data comes from local JSON)
export const routeAPI = {
  get: async (id) => ({ data: { success: false, data: null } }),
  getAll: async () => ({ data: { success: false, data: [] } }),
  create: async () => ({ data: { success: false, data: null } }),
  update: async () => ({ data: { success: false, data: null } }),
  delete: async () => ({ data: { success: false, data: null } }),
  getRoutes: async () => ({ data: { success: false, data: [] } }),
  getLocations: async () => ({ data: { success: false, data: [] } }),
  getScheduleByDate: async () => ({ data: { success: false, data: [] } }),
  getSchedules: async () => ({ data: { success: false, data: [] } }),
  getBusesByRoute: async () => ({ data: { success: false, data: [] } }),
  updateStatus: async () => ({ data: { success: false, data: null } })
}

// Export default api instance for other uses
export default api
