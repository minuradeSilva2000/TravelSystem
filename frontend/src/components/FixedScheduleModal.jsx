import React, { useState, useEffect, useCallback } from 'react';
import { toast } from 'react-hot-toast';
import { Calendar, Search, Download, Bus, Clock, MapPin, X, Filter, RefreshCw, AlertTriangle } from 'lucide-react';
import routesData from '../data/routes.json';

// Error Boundary Component
class ScheduleModalErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('ScheduleModal Error Boundary Caught:', {
      error: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString()
    });
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-soft-lg max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-semibold text-red-900">Schedule Error</h3>
            </div>
            <p className="text-gray-600 mb-4">
              An error occurred while loading the schedule. Please try again.
            </p>
            <div className="bg-gray-50 p-3 rounded-lg mb-4">
              <p className="text-sm text-gray-700 font-mono">
                {this.state.error?.message || 'Unknown error occurred'}
              </p>
            </div>
            <button
              onClick={this.props.onClose}
              className="w-full px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors"
            >
              Close Schedule
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

const FixedScheduleModal = ({ onClose, filters = {} }) => {
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(false);
  const [scheduleData, setScheduleData] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filteredBuses, setFilteredBuses] = useState([]);
  const [usingFallback, setUsingFallback] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState(null);

  // Helper function to categorize time
  const getTimeCategory = (time) => {
    if (!time) return 'morning';
    const hour = parseInt(time.split(':')[0]);
    if (hour >= 5 && hour < 12) return 'morning';
    if (hour >= 12 && hour < 17) return 'afternoon';
    if (hour >= 17 && hour < 21) return 'evening';
    return 'night';
  };

  // Format helpers
  const formatTime = (time) => {
    if (!time) return 'N/A';
    return time;
  };

  const formatPrice = (price) => {
    if (!price) return 'N/A';
    return `LKR ${price}`;
  };

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'certified': return 'bg-green-100 text-green-800';
      case 'pending': return 'bg-yellow-100 text-yellow-800';
      case 'inactive': return 'bg-red-100 text-red-800';
      default: return 'bg-gray-100 text-gray-800';
    }
  };

  // Load schedule data with API fallback to local JSON
  const loadScheduleData = useCallback(async (date) => {
    setLoading(true);
    setError(null);
    setUsingFallback(false);

    try {
      console.log(`🔄 Loading schedule for date: ${date}`);
      
      // Try API first (with timeout)
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout
      
      const response = await fetch(`/api/routes/schedule?date=${date}`, {
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
        }
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        throw new Error(`API responded with status: ${response.status}`);
      }

      const data = await response.json();
      
      // Validate data structure
      if (data && data.success && data.data) {
        console.log('✅ API schedule data loaded successfully');
        setScheduleData(data.data);
        setFilteredBuses(data.data.buses || []);
        setSelectedDate(data.data.selectedDate || date);
      } else {
        throw new Error(data?.message || 'API returned unsuccessful response');
      }

    } catch (error) {
      console.warn('⚠️ API failed, using local fallback:', error.message);
      
      // Fallback to local JSON data
      try {
        const localRoutes = routesData?.data?.routes || [];
        
        if (!Array.isArray(localRoutes)) {
          throw new Error('Local routes data is not an array');
        }

        // Filter routes based on date and filters
        let filteredRoutes = [...localRoutes];
        
        if (date) {
          filteredRoutes = filteredRoutes.filter(route => 
            route.departureDate === date
          );
        }

        // Apply additional filters
        if (filters.from) {
          filteredRoutes = filteredRoutes.filter(route => 
            route.departureLocation === filters.from
          );
        }

        if (filters.to) {
          filteredRoutes = filteredRoutes.filter(route => 
            route.arrivalLocation === filters.to
          );
        }

        // Transform to schedule format with all required fields
        const scheduleData = {
          selectedDate: date,
          buses: filteredRoutes.map(route => ({
            _id: route._id || `route-${Date.now()}-${Math.random()}`,
            busId: route.busId || 'N/A',
            routeName: route.routeName || 'Unknown Route',
            busType: route.busType || 'Standard',
            status: route.status || 'Certified',
            departureTime: route.departureTime || 'N/A',
            arrivalTime: route.arrivalTime || 'N/A',
            departureLocation: route.departureLocation || 'Unknown',
            arrivalLocation: route.arrivalLocation || 'Unknown',
            departureDate: route.departureDate || date,
            price: route.price || 0,
            busImageUrl: route.busImageUrl || '',
            // Additional schedule-specific fields
            availableSeats: Math.floor(Math.random() * 20) + 30,
            totalSeats: 50,
            seatUtilization: Math.floor(Math.random() * 30) + 60,
            bookedSeats: Math.floor(Math.random() * 15) + 10,
            timeCategory: getTimeCategory(route.departureTime)
          })),
          summary: {
            totalBuses: filteredRoutes.length,
            totalAvailableSeats: filteredRoutes.reduce((sum, route) => sum + 30, 0),
            totalBookedSeats: filteredRoutes.reduce((sum, route) => sum + 15, 0),
            fullyBookedBuses: Math.floor(filteredRoutes.length * 0.2),
            morningBuses: filteredRoutes.filter(r => getTimeCategory(r.departureTime) === 'morning').length,
            afternoonBuses: filteredRoutes.filter(r => getTimeCategory(r.departureTime) === 'afternoon').length,
            eveningBuses: filteredRoutes.filter(r => getTimeCategory(r.departureTime) === 'evening').length,
            nightBuses: filteredRoutes.filter(r => getTimeCategory(r.departureTime) === 'night').length
          }
        };

        setScheduleData(scheduleData);
        setFilteredBuses(scheduleData.buses);
        setSelectedDate(date);
        setUsingFallback(true);
        
        console.log('✅ Local fallback data loaded successfully');
        toast.success(`Schedule loaded from local data (${filteredRoutes.length} routes found)`);
        
      } catch (fallbackError) {
        console.error('❌ Local fallback also failed:', fallbackError);
        setError(fallbackError.message);
        toast.error('Failed to load schedule data. Please refresh the page.');
      }
    } finally {
      setLoading(false);
    }
  }, [filters]);

  // Manual refresh function
  const handleRefresh = useCallback(async () => {
    if (selectedDate) {
      setRefreshing(true);
      try {
        await loadScheduleData(selectedDate);
        toast.success('Schedule refreshed successfully!');
      } catch (error) {
        toast.error('Failed to refresh schedule');
      } finally {
        setRefreshing(false);
      }
    }
  }, [selectedDate, loadScheduleData]);

  // Date change handler
  const handleDateChange = useCallback(async (date) => {
    await loadScheduleData(date);
  }, [loadScheduleData]);

  // Search functionality
  useEffect(() => {
    if (!scheduleData?.buses || !Array.isArray(scheduleData.buses)) return;

    const filtered = scheduleData.buses.filter(bus => 
      (bus.busId && bus.busId.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (bus.routeName && bus.routeName.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (bus.departureLocation && bus.departureLocation.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (bus.arrivalLocation && bus.arrivalLocation.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (bus.busType && bus.busType.toLowerCase().includes(searchTerm.toLowerCase()))
    );
    setFilteredBuses(filtered);
  }, [searchTerm, scheduleData]);

  // Initialize with today's date
  useEffect(() => {
    const today = new Date().toISOString().split('T')[0];
    setSelectedDate(today);
    handleDateChange(today);
  }, []);

  // PDF generation
  const handleGeneratePDF = () => {
    if (!scheduleData || !Array.isArray(filteredBuses) || filteredBuses.length === 0) {
      toast.error('No schedule data available for report generation');
      return;
    }

    try {
      const printWindow = window.open('', '_blank');
      
      // Generate table rows safely
      const tableRows = filteredBuses.map(route => {
        try {
          return `<tr>
            <td>${route.busId || 'N/A'}</td>
            <td>${route.routeName || 'N/A'}</td>
            <td>${route.departureLocation || 'N/A'}</td>
            <td>${route.arrivalLocation || 'N/A'}</td>
            <td>${formatTime(route.departureTime)}</td>
            <td>${formatTime(route.arrivalTime)}</td>
            <td>${route.busType || 'N/A'}</td>
            <td>${route.status || 'N/A'}</td>
            <td>${formatPrice(route.price)}</td>
          </tr>`;
        } catch (err) {
          console.warn('Error processing route for PDF:', err);
          return `<tr><td colspan="9">Error processing route</td></tr>`;
        }
      }).join('');

      const tableHTML = `
        <html>
          <head>
            <title>SLIIT Bus Schedule Report</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 20px; }
              h1 { color: #2563eb; text-align: center; }
              .fallback-notice { background: #fef3c7; border: 1px solid #f59e0b; padding: 10px; border-radius: 5px; margin-bottom: 20px; }
              table { width: 100%; border-collapse: collapse; margin-top: 20px; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background-color: #f2f2f2; font-weight: bold; }
              .summary { margin: 20px 0; padding: 15px; background: #f8f9fa; border-radius: 5px; }
            </style>
          </head>
          <body>
            <h1>SLIIT Bus Schedule Report</h1>
            ${usingFallback ? '<div class="fallback-notice"><strong>⚠️ Using Local Fallback Data</strong> - API was unavailable, showing data from local JSON.</div>' : ''}
            <div class="summary">
              <p><strong>Date:</strong> ${selectedDate}</p>
              <p><strong>Total Routes:</strong> ${filteredBuses.length}</p>
              <p><strong>Data Source:</strong> ${usingFallback ? 'Local JSON Fallback' : 'API'}</p>
            </div>
            <table>
              <thead>
                <tr>
                  <th>Bus ID</th>
                  <th>Route Name</th>
                  <th>From</th>
                  <th>To</th>
                  <th>Departure</th>
                  <th>Arrival</th>
                  <th>Bus Type</th>
                  <th>Status</th>
                  <th>Price</th>
                </tr>
              </thead>
              <tbody>
                ${tableRows}
              </tbody>
            </table>
          </body>
        </html>
      `;
      
      printWindow.document.write(tableHTML);
      printWindow.document.close();
      printWindow.print();
      toast.success('Schedule report generated successfully');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Failed to generate schedule report');
    }
  };

  // Handle error state
  if (error) {
    return (
      <ScheduleModalErrorBoundary onClose={onClose}>
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-soft-lg max-w-md w-full p-6">
            <div className="flex items-center gap-3 mb-4">
              <AlertTriangle className="w-6 h-6 text-red-500" />
              <h3 className="text-lg font-semibold text-red-900">Loading Error</h3>
            </div>
            <p className="text-gray-600 mb-4">
              Failed to load schedule data. Please try again.
            </p>
            <div className="bg-gray-50 p-3 rounded-lg mb-4">
              <p className="text-sm text-gray-700 font-mono">{error}</p>
            </div>
            <div className="flex gap-3">
              <button
                onClick={() => {
                  setError(null);
                  handleDateChange(selectedDate);
                }}
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
              >
                Retry
              </button>
              <button
                onClick={onClose}
                className="flex-1 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700 transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      </ScheduleModalErrorBoundary>
    );
  }

  return (
    <ScheduleModalErrorBoundary onClose={onClose}>
      <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl shadow-soft-lg max-w-6xl w-full max-h-[90vh] overflow-y-auto animate-slide-up">
          {/* Header */}
          <div className="p-6 border-b border-gray-200">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">Bus Schedule Search</h2>
                  <p className="text-gray-600 text-sm">
                    Find buses scheduled for specific date {usingFallback && '(Local Data)'}
                  </p>
                </div>
              </div>
              <button
                onClick={onClose}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors duration-200"
              >
                <X className="w-5 h-5 text-gray-500" />
              </button>
            </div>
          </div>

          {/* Date Selection */}
          <div className="p-6 border-b border-gray-200">
            <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center">
              <div className="flex-1">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Select Date
                </label>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  max={new Date().toISOString().split('T')[0]}
                />
              </div>

              {scheduleData && (
                <div className="flex gap-3 flex-wrap">
                  <div className="text-sm text-gray-600 flex items-center">
                    <span className="font-semibold text-blue-600">{scheduleData.summary.totalBuses}</span> routes found
                  </div>
                  <button
                    onClick={handleRefresh}
                    disabled={refreshing}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
                  >
                    <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                    {refreshing ? 'Refreshing...' : 'Refresh'}
                  </button>
                  <button
                    onClick={handleGeneratePDF}
                    className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 flex items-center gap-2"
                  >
                    <Download className="w-4 h-4" />
                    Generate PDF
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Search Bar */}
          {scheduleData && (
            <div className="p-6 border-b border-gray-200">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search by bus ID, route, location..."
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          )}

          {/* Content */}
          <div className="p-6">
            {loading ? (
              <div className="flex justify-center items-center py-12">
                <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-spin">
                  <Bus className="w-8 h-8 text-blue-600" />
                </div>
                <p className="text-gray-600">
                  {usingFallback ? 'Loading schedule from local data...' : 'Loading schedule...'}
                </p>
              </div>
            ) : !scheduleData ? (
              <div className="text-center py-12">
                <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">Select a Date</h3>
                <p className="text-gray-500">Choose a date to view scheduled buses</p>
              </div>
            ) : !Array.isArray(filteredBuses) || filteredBuses.length === 0 ? (
              <div className="text-center py-12">
                <Bus className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900 mb-2">No Routes Found</h3>
                <p className="text-gray-500">
                  {searchTerm ? 'Try adjusting your search terms' : 'No routes scheduled for this date'}
                </p>
              </div>
            ) : (
              <div>
                {/* Summary Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-blue-600 text-sm font-medium">Total Routes</p>
                        <p className="text-2xl font-bold text-blue-900">{scheduleData.summary.totalBuses}</p>
                      </div>
                      <Bus className="w-8 h-8 text-blue-500" />
                    </div>
                  </div>

                  <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-green-600 text-sm font-medium">Morning</p>
                        <p className="text-2xl font-bold text-green-900">{scheduleData.summary.morningBuses || 0}</p>
                      </div>
                      <div className="w-8 h-8 bg-green-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm">M</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-yellow-600 text-sm font-medium">Afternoon</p>
                        <p className="text-2xl font-bold text-yellow-900">{scheduleData.summary.afternoonBuses || 0}</p>
                      </div>
                      <div className="w-8 h-8 bg-yellow-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm">A</span>
                      </div>
                    </div>
                  </div>

                  <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="text-purple-600 text-sm font-medium">Evening</p>
                        <p className="text-2xl font-bold text-purple-900">{scheduleData.summary.eveningBuses || 0}</p>
                      </div>
                      <div className="w-8 h-8 bg-purple-500 rounded-full flex items-center justify-center">
                        <span className="text-white text-sm">E</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Routes Table */}
                <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead className="bg-gray-50">
                        <tr>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Bus ID
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Route Name
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            From
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            To
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Departure
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Arrival
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Bus Type
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Status
                          </th>
                          <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                            Price
                          </th>
                        </tr>
                      </thead>
                      <tbody className="bg-white divide-y divide-gray-200">
                        {filteredBuses.map((route, index) => (
                          <tr key={route._id || index} className="hover:bg-gray-50 transition-colors">
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                                {route.busId || 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm font-medium text-gray-900">
                                {route.routeName || 'N/A'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {route.departureLocation || 'N/A'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {route.arrivalLocation || 'N/A'}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {formatTime(route.departureTime)}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm text-gray-900">
                                {formatTime(route.arrivalTime)}
                              </div>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="text-sm text-gray-600 bg-gray-100 px-2 py-1 rounded">
                                {route.busType || 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(route.status)}`}>
                                {route.status || 'N/A'}
                              </span>
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <div className="text-sm font-medium text-gray-900">
                                {formatPrice(route.price)}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </ScheduleModalErrorBoundary>
  );
};

export default FixedScheduleModal;
