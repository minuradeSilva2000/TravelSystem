import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { Bus, Plus, Edit, Trash2, Search, MapPin, Calendar, Download, Filter, LogOut, X, Wrench } from 'lucide-react';

// Import local data
import routesData from '../data/routes.json';

// Import existing UI components
import DeleteModal from '../components/DeleteModal';
import FixedScheduleModal from '../components/FixedScheduleModal';

const CRUDDashboard = ({ onLogout }) => {
  // State management
  const [routes, setRoutes] = useState([]);
  const [filteredRoutes, setFilteredRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [showExtraLogout, setShowExtraLogout] = useState(true);

  // Form data for add/edit
  const [formData, setFormData] = useState({
    routeName: '',
    busType: 'AC',
    status: 'Certified',
    departureTime: '',
    arrivalTime: '',
    departureLocation: '',
    arrivalLocation: '',
    departureDate: new Date().toISOString().split('T')[0],
    price: '',
    busImageUrl: ''
  });

  // Filters state
  const [filters, setFilters] = useState({
    search: '',
    from: '',
    to: '',
    endDate: new Date().toISOString().split('T')[0]
  });

  // Load routes from local JSON
  const loadRoutes = useCallback(() => {
    try {
      setLoading(true);
      
      // Safe JSON loading with validation
      if (!routesData || !routesData.data || !Array.isArray(routesData.data.routes)) {
        console.error('Invalid routes data structure:', routesData);
        setRoutes([]);
        setFilteredRoutes([]);
        setLoading(false);
        return;
      }

      const allRoutes = routesData.data.routes || [];
      console.log(`✅ Successfully loaded ${allRoutes.length} routes`);
      
      // Ensure routes have required fields
      const validatedRoutes = allRoutes.map(route => ({
        _id: route._id || `route-${Math.random()}`,
        busId: route.busId || 'N/A',
        routeName: route.routeName || 'Unknown Route',
        busType: route.busType || 'Standard',
        status: route.status || 'Certified',
        departureTime: route.departureTime || 'N/A',
        arrivalTime: route.arrivalTime || 'N/A',
        departureLocation: route.departureLocation || 'Unknown',
        arrivalLocation: route.arrivalLocation || 'Unknown',
        departureDate: route.departureDate || new Date().toISOString().split('T')[0],
        price: route.price || 0,
        busImageUrl: route.busImageUrl || ''
      }));

      setRoutes(validatedRoutes);
      setFilteredRoutes(validatedRoutes);
      setLoading(false);
      
      toast.success(`Loaded ${validatedRoutes.length} routes successfully`);
      
    } catch (error) {
      console.error('❌ Error loading routes:', error);
      setRoutes([]);
      setFilteredRoutes([]);
      setLoading(false);
      toast.error('Failed to load routes data');
    }
  }, []);

  // Generate locations dynamically from routes
  const locations = useMemo(() => {
    if (!routes || !Array.isArray(routes)) {
      return { departureLocations: [], arrivalLocations: [] };
    }
    
    const departureLocations = [...new Set(routes.map(r => r.departureLocation).filter(Boolean))];
    const arrivalLocations = [...new Set(routes.map(r => r.arrivalLocation).filter(Boolean))];
    
    return { departureLocations, arrivalLocations };
  }, [routes]);

  // Time format fix (AM/PM)
  const formatTime = (time) => {
    if (!time) return "N/A";
    const [h, m] = time.trim().split(":");
    let hour = parseInt(h);
    const ampm = hour >= 12 ? "PM" : "AM";
    hour = hour % 12 || 12;
    return `${hour}:${m} ${ampm}`;
  };

  // Format helpers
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

  // Apply filters and search
  const applyFilters = useCallback(() => {
    let filtered = [...routes];

    // Apply search filter
    if (filters.search) {
      const searchLower = filters.search.toLowerCase();
      filtered = filtered.filter(route => 
        route.routeName?.toLowerCase().includes(searchLower) ||
        route.busId?.toLowerCase().includes(searchLower) ||
        route.departureLocation?.toLowerCase().includes(searchLower) ||
        route.arrivalLocation?.toLowerCase().includes(searchLower) ||
        route.busType?.toLowerCase().includes(searchLower)
      );
    }

    // Apply from location filter
    if (filters.from) {
      filtered = filtered.filter(route => route.departureLocation === filters.from);
    }

    // Apply to location filter
    if (filters.to) {
      filtered = filtered.filter(route => route.arrivalLocation === filters.to);
    }

    // Apply date filter
    if (filters.endDate) {
      filtered = filtered.filter(route => route.departureDate === filters.endDate);
    }

    setFilteredRoutes(filtered);
    console.log(`🔍 Filtered to ${filtered.length} routes`);
  }, [routes, filters]);

  // Apply filters whenever dependencies change
  useEffect(() => {
    applyFilters();
  }, [applyFilters]);

  // Initial load
  useEffect(() => {
    loadRoutes();
  }, [loadRoutes]);

  // Handle filter changes
  const handleFilterChange = (filterType, value) => {
    setFilters(prev => ({
      ...prev,
      [filterType]: value
    }));
  };

  // Clear all filters
  const handleClearFilters = () => {
    setFilters({
      search: '',
      from: '',
      to: '',
      endDate: new Date().toISOString().split('T')[0]
    });
  };

  // Handle form input changes
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Reset form
  const resetForm = () => {
    setFormData({
      routeName: '',
      busType: 'AC',
      status: 'Certified',
      departureTime: '',
      arrivalTime: '',
      departureLocation: '',
      arrivalLocation: '',
      departureDate: new Date().toISOString().split('T')[0],
      price: '',
      busImageUrl: ''
    });
  };

  // Handle add route
  const handleAddRoute = () => {
    resetForm();
    setShowAddModal(true);
  };

  // Handle edit route
  const handleEditRoute = (route) => {
    if (!route) return;
    setSelectedRoute(route);
    setFormData({
      routeName: route.routeName || '',
      busType: route.busType || 'AC',
      status: route.status || 'Certified',
      departureTime: route.departureTime || '',
      arrivalTime: route.arrivalTime || '',
      departureLocation: route.departureLocation || '',
      arrivalLocation: route.arrivalLocation || '',
      departureDate: route.departureDate || new Date().toISOString().split('T')[0],
      price: route.price || '',
      busImageUrl: route.busImageUrl || ''
    });
    setShowEditModal(true);
  };

  // Handle delete route
  const handleDeleteRoute = (route) => {
    if (!route) return;
    setSelectedRoute(route);
    setShowDeleteModal(true);
  };

  // Handle save route (add/edit)
  const handleSaveRoute = async () => {
    try {
      if (!formData.routeName || !formData.departureLocation || !formData.arrivalLocation) {
        toast.error('Please fill in all required fields');
        return;
      }

      if (showEditModal && selectedRoute) {
        // Update existing route
        setRoutes(prev =>
          prev.map(r => r._id === selectedRoute._id ? { ...r, ...formData } : r)
        );
        toast.success('Route updated successfully');
        setShowEditModal(false);
      } else {
        // Add new route
        const newRoute = {
          _id: Date.now().toString(),
          busId: `BUS${String(Date.now()).slice(-3)}`,
          ...formData
        };
        setRoutes(prev => [...prev, newRoute]);
        toast.success('Route added successfully');
        setShowAddModal(false);
      }
      
      resetForm();
      setSelectedRoute(null);
    } catch (error) {
      console.error('Error saving route:', error);
      toast.error('Failed to save route');
    }
  };

  // Handle confirm delete
  const handleConfirmDelete = () => {
    try {
      if (!selectedRoute) return;
      setRoutes(prev =>
        prev.filter(r => r._id !== selectedRoute._id)
      );
      toast.success('Route deleted successfully');
      setShowDeleteModal(false);
      setSelectedRoute(null);
    } catch (error) {
      console.error('Error deleting route:', error);
      toast.error('Failed to delete route');
    }
  };

  // Handle PDF generation
  const handleGeneratePDF = () => {
    try {
      const displayData = filteredRoutes.length > 0 ? filteredRoutes : routes;
      
      if (displayData.length === 0) {
        toast.error('No routes to export');
        return;
      }

      const printWindow = window.open('', '_blank');
      const tableHTML = `
        <html>
          <head>
            <title>SLIIT Bus Routes Report</title>
            <style>
              body { font-family: Arial, sans-serif; margin: 20px; }
              h1 { color: #2563eb; text-align: center; }
              table { width: 100%; border-collapse: collapse; margin-top: 20px; }
              th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
              th { background-color: #f2f2f2; font-weight: bold; }
              .summary { margin: 20px 0; padding: 15px; background: #f8f9fa; border-radius: 5px; }
            </style>
          </head>
          <body>
            <h1>SLIIT Bus Routes Report</h1>
            <div class="summary">
              <p><strong>Total Routes:</strong> ${displayData.length}</p>
              <p><strong>Generated:</strong> ${new Date().toLocaleString()}</p>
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
                ${displayData.map(route => `
                  <tr>
                    <td>${route.busId || 'N/A'}</td>
                    <td>${route.routeName || 'N/A'}</td>
                    <td>${route.departureLocation || 'N/A'}</td>
                    <td>${route.arrivalLocation || 'N/A'}</td>
                    <td>${formatTime(route.departureTime)}</td>
                    <td>${formatTime(route.arrivalTime)}</td>
                    <td>${route.busType || 'N/A'}</td>
                    <td>${route.status || 'N/A'}</td>
                    <td>LKR ${route.price || 0}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </body>
        </html>
      `;
      printWindow.document.write(tableHTML);
      printWindow.document.close();
      printWindow.print();
      toast.success('PDF report generated successfully');
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Failed to generate PDF report');
    }
  };

  // Always render display data
  const displayData = filteredRoutes.length > 0 ? filteredRoutes : routes;

  // Handle loading state
  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 animate-spin">
            <Bus className="w-8 h-8 text-blue-600" />
          </div>
          <p className="text-gray-600">Loading routes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-4 md:p-6 lg:p-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between gap-4 mb-8 p-6 bg-white rounded-xl shadow-soft-lg border border-gray-100 transition-all duration-300 hover:shadow-soft">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center transition-all duration-300 hover:bg-blue-200 hover:scale-105">
              <Bus className="w-6 h-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900 mb-1">SLIIT Bus Route Management</h1>
              <p className="text-gray-600 text-sm">Manage bus routes, schedules, and transport operations</p>
            </div>
          </div>
          <Link
            to="/data-fix"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-colors shadow-sm text-sm font-medium shrink-0"
          >
            <Wrench className="w-4 h-4" />
            Data Fix Console
          </Link>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium">Total Routes</p>
                <p className="text-3xl font-bold">{displayData.length}</p>
              </div>
              <Filter className="w-8 h-8 text-blue-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-green-500 to-green-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-green-100 text-sm font-medium">Certified</p>
                <p className="text-3xl font-bold">{displayData.filter(r => r.status?.toLowerCase() === 'certified').length}</p>
              </div>
              <Bus className="w-8 h-8 text-green-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-yellow-100 text-sm font-medium">Pending</p>
                <p className="text-3xl font-bold">{displayData.filter(r => r.status?.toLowerCase() === 'pending').length}</p>
              </div>
              <Calendar className="w-8 h-8 text-yellow-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-500 to-purple-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-purple-100 text-sm font-medium">Total Revenue</p>
                <p className="text-3xl font-bold">LKR {displayData.reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0).toLocaleString()}</p>
              </div>
              <Filter className="w-8 h-8 text-purple-200" />
            </div>
          </div>
        </div>
      </div>

      {/* Add Route Button */}
      <div className="mb-6">
        <button
          onClick={handleAddRoute}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors shadow-md hover:shadow-lg"
        >
          <Plus className="w-5 h-5" />
          <span className="font-medium">Add New Route</span>
        </button>
      </div>

      {/* Search and Filter */}
      <div className="bg-white p-4 rounded-xl shadow-soft-lg border border-gray-100 mb-6">
        <div className="flex flex-wrap gap-4 items-center">
          {/* Search Input */}
          <div className="flex-1 min-w-[200px]">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="text"
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                placeholder="Search routes..."
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* From Location Dropdown */}
          <div className="min-w-[160px]">
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <select
                value={filters.from}
                onChange={(e) => handleFilterChange('from', e.target.value)}
                className="w-full pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none"
              >
                <option value="">From Location</option>
                {(locations.departureLocations || []).map((location) => (
                  <option key={`from-${location}`} value={location}>
                    {location}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* To Location Dropdown */}
          <div className="min-w-[160px]">
            <div className="relative">
              <MapPin className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <select
                value={filters.to}
                onChange={(e) => handleFilterChange('to', e.target.value)}
                className="w-full pl-10 pr-8 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 appearance-none"
              >
                <option value="">To Location</option>
                {(locations.arrivalLocations || []).map((location) => (
                  <option key={`to-${location}`} value={location}>
                    {location}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Date Picker */}
          <div className="min-w-[160px]">
            <div className="relative">
              <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => handleFilterChange('endDate', e.target.value)}
                className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
              />
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 ml-auto">
            <button
              onClick={handleClearFilters}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
            >
              Clear Filters
            </button>

            <button
              onClick={handleGeneratePDF}
              className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
            >
              <Download className="w-4 h-4" />
              PDF
            </button>

            <button
              onClick={() => setShowScheduleModal(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
            >
              <Calendar className="w-4 h-4" />
              Schedule/Search
            </button>
          </div>
        </div>
      </div>

      {/* Routes Table - ALWAYS RENDER */}
      <div className="bg-white rounded-xl shadow-soft-lg border border-gray-100">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Image
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Bus ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Route Name
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Bus Type
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  From
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  To
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Departure
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Arrival
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Price
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {displayData.map((route) => (
                <tr key={route._id || Math.random()} className="hover:bg-gray-50 transition-colors">
                  {/* Bus Image */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <img
                      src={route.busImageUrl || `https://via.placeholder.com/64x48?text=BUS${route.busId}`}
                      alt={route.routeName || 'Bus'}
                      className="w-16 h-12 object-cover rounded-lg"
                      onError={(e) => {
                        e.target.src = "https://images.unsplash.com/photo-1578662996442-48f60103fc96?w=64&h=48&fit=crop";
                      }}
                    />
                  </td>

                  {/* Bus ID */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                      {route.busId || 'N/A'}
                    </span>
                  </td>

                  {/* Route Name */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {route.routeName || 'N/A'}
                    </div>
                  </td>

                  {/* Bus Type */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className="text-sm text-gray-600 bg-gray-100 px-2 py-1 rounded">
                      {route.busType || 'N/A'}
                    </span>
                  </td>

                  {/* Status */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getStatusColor(route.status)}`}>
                      {route.status || 'N/A'}
                    </span>
                  </td>

                  {/* From Location */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {route.departureLocation || 'N/A'}
                    </div>
                  </td>

                  {/* To Location */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {route.arrivalLocation || 'N/A'}
                    </div>
                  </td>

                  {/* Departure Time */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {formatTime(route.departureTime)}
                    </div>
                  </td>

                  {/* Arrival Time */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-900">
                      {formatTime(route.arrivalTime)}
                    </div>
                  </td>

                  {/* Price */}
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {formatPrice(route.price)}
                    </div>
                  </td>

                  {/* Actions */}
                  <td className="px-6 py-4 whitespace-nowrap text-sm font-medium">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEditRoute(route)}
                        className="text-blue-600 hover:text-blue-900 transition-colors"
                        title="Edit Route"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDeleteRoute(route)}
                        className="text-red-600 hover:text-red-900 transition-colors"
                        title="Delete Route"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Route Modal */}
      {(showAddModal || showEditModal) && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-soft-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-2xl font-bold mb-2">
                    {showAddModal ? 'Add New Route' : 'Edit Route'}
                  </h2>
                  <p className="text-blue-100">
                    {showAddModal ? 'Create a new bus route' : 'Update route information'}
                  </p>
                </div>
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                  }}
                  className="text-white/80 hover:text-white transition-colors p-2 hover:bg-white/10 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Form */}
            <div className="p-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Route Name */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Route Name *
                  </label>
                  <input
                    type="text"
                    name="routeName"
                    value={formData.routeName}
                    onChange={handleFormChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g., Rajagiriya - SLIIT"
                  />
                </div>

                {/* Departure Location */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <MapPin className="inline w-4 h-4 mr-1" />
                    Departure Location *
                  </label>
                  <input
                    type="text"
                    name="departureLocation"
                    value={formData.departureLocation}
                    onChange={handleFormChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g., Rajagiriya"
                  />
                </div>

                {/* Arrival Location */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <MapPin className="inline w-4 h-4 mr-1" />
                    Arrival Location *
                  </label>
                  <input
                    type="text"
                    name="arrivalLocation"
                    value={formData.arrivalLocation}
                    onChange={handleFormChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g., SLIIT"
                  />
                </div>

                {/* Departure Time */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Calendar className="inline w-4 h-4 mr-1" />
                    Departure Time *
                  </label>
                  <input
                    type="time"
                    name="departureTime"
                    value={formData.departureTime}
                    onChange={handleFormChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Arrival Time */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Calendar className="inline w-4 h-4 mr-1" />
                    Arrival Time *
                  </label>
                  <input
                    type="time"
                    name="arrivalTime"
                    value={formData.arrivalTime}
                    onChange={handleFormChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Bus Type */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Bus className="inline w-4 h-4 mr-1" />
                    Bus Type
                  </label>
                  <select
                    name="busType"
                    value={formData.busType}
                    onChange={handleFormChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="AC">AC</option>
                    <option value="Non-AC">Non-AC</option>
                    <option value="Luxury">Luxury</option>
                    <option value="Normal">Normal</option>
                  </select>
                </div>

                {/* Status */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Status
                  </label>
                  <select
                    name="status"
                    value={formData.status}
                    onChange={handleFormChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="Certified">Certified</option>
                    <option value="Pending">Pending</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                {/* Price */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Price (LKR) *
                  </label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleFormChange}
                    required
                    min="0"
                    step="50"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="e.g., 1500"
                  />
                </div>

                {/* Bus Image URL */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Bus Image URL
                  </label>
                  <input
                    type="url"
                    name="busImageUrl"
                    value={formData.busImageUrl}
                    onChange={handleFormChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    placeholder="https://example.com/bus-image.jpg"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-4 mt-8">
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setShowEditModal(false);
                  }}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveRoute}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                >
                  {showAddModal ? 'Add Route' : 'Update Route'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && selectedRoute && (
        <DeleteModal
          route={selectedRoute}
          onClose={() => setShowDeleteModal(false)}
          onConfirm={handleConfirmDelete}
        />
      )}

      {/* Schedule Modal */}
      {showScheduleModal && (
        <FixedScheduleModal
          onClose={() => setShowScheduleModal(false)}
          filters={filters}
        />
      )}
    </div>
  );
};

export default CRUDDashboard;
