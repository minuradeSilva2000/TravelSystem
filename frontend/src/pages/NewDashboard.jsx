import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { toast } from 'react-hot-toast';
import { Bus, Plus, TrendingUp, Users, Clock } from 'lucide-react';

// Import components
import SearchFilter from '../components/SearchFilter';
import RouteTable from '../components/RouteTable';
import AddEditRouteModal from '../components/AddEditRouteModal';
import PDFExport from '../components/PDFExport';
import LogoutButton from '../components/LogoutButton';
import { generateRouteReport } from '../utils/simplePdfGenerator';

// Import local data
import routesData from '../data/routes.json';

const NewDashboard = ({ onLogout }) => {
  // State management
  const [routes, setRoutes] = useState([]);
  const [filteredRoutes, setFilteredRoutes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [selectedRoute, setSelectedRoute] = useState(null);
  const [isEditMode, setIsEditMode] = useState(false);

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
      const allRoutes = routesData.data.routes || [];
      setRoutes(allRoutes);
      setFilteredRoutes(allRoutes);
    } catch (error) {
      console.error('Error loading routes:', error);
      toast.error('Failed to load routes');
    } finally {
      setLoading(false);
    }
  }, []);

  // Generate locations dynamically from routes
  const locations = useMemo(() => {
    if (!routes || routes.length === 0) {
      return { departureLocations: [], arrivalLocations: [] };
    }
    
    const departureLocations = [...new Set(routes.map(r => r.departureLocation).filter(Boolean))];
    const arrivalLocations = [...new Set(routes.map(r => r.arrivalLocation).filter(Boolean))];
    
    return { departureLocations, arrivalLocations };
  }, [routes]);

  // Apply filters to routes
  const applyFilters = useCallback(() => {
    let filtered = [...routes];

    // Apply search filter
    if (filters.search) {
      const searchTerm = filters.search.toLowerCase();
      filtered = filtered.filter(route => 
        route.routeName?.toLowerCase().includes(searchTerm) ||
        route.busId?.toLowerCase().includes(searchTerm) ||
        route.departureLocation?.toLowerCase().includes(searchTerm) ||
        route.arrivalLocation?.toLowerCase().includes(searchTerm)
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
  }, [routes, filters]);

  // Apply filters whenever routes or filters change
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

  // Handle route selection
  const handleRouteSelect = (route) => {
    setSelectedRoute(route);
  };

  // Handle add route
  const handleAddRoute = () => {
    setSelectedRoute(null);
    setIsEditMode(false);
    setShowModal(true);
  };

  // Handle edit route
  const handleEditRoute = (route) => {
    setSelectedRoute(route);
    setIsEditMode(true);
    setShowModal(true);
  };

  // Handle delete route
  const handleDeleteRoute = (route) => {
    if (window.confirm(`Are you sure you want to delete route "${route.routeName}"?`)) {
      const updatedRoutes = routes.filter(r => r._id !== route._id);
      setRoutes(updatedRoutes);
      toast.success('Route deleted successfully');
    }
  };

  // Handle save route (add/edit)
  const handleSaveRoute = async (routeData) => {
    try {
      if (isEditMode && selectedRoute) {
        // Update existing route
        const updatedRoutes = routes.map(route => 
          route._id === selectedRoute._id 
            ? { ...route, ...routeData }
            : route
        );
        setRoutes(updatedRoutes);
        toast.success('Route updated successfully');
      } else {
        // Add new route
        const newRoute = {
          _id: Date.now().toString(),
          busId: `BUS${String(Date.now()).slice(-3)}`,
          ...routeData
        };
        const updatedRoutes = [...routes, newRoute];
        setRoutes(updatedRoutes);
        toast.success('Route added successfully');
      }
      
      setShowModal(false);
      setSelectedRoute(null);
    } catch (error) {
      console.error('Error saving route:', error);
      toast.error('Failed to save route');
    }
  };

  // Handle search schedule
  const handleSearchSchedule = () => {
    toast.info('Schedule search functionality would be implemented here');
  };

  // Handle PDF generation
  const handleGeneratePDF = () => {
    try {
      const result = generateRouteReport(filteredRoutes, filters);
      if (result?.success) {
        toast.success('PDF report generated successfully');
      } else {
        toast.error(result?.error || 'Failed to generate PDF report');
      }
    } catch (error) {
      console.error('Error generating PDF:', error);
      toast.error('Failed to generate PDF report');
    }
  };

  // Calculate summary statistics
  const summary = useMemo(() => {
    const total = filteredRoutes.length;
    const certified = filteredRoutes.filter(r => r.status?.toLowerCase() === 'certified').length;
    const pending = filteredRoutes.filter(r => r.status?.toLowerCase() === 'pending').length;
    const totalRevenue = filteredRoutes.reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0);

    return { total, certified, pending, totalRevenue };
  }, [filteredRoutes]);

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
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <div className="bg-gradient-to-br from-blue-500 to-blue-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-blue-100 text-sm font-medium">Total Routes</p>
                <p className="text-3xl font-bold">{summary.total}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-blue-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-green-500 to-green-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-green-100 text-sm font-medium">Certified</p>
                <p className="text-3xl font-bold">{summary.certified}</p>
              </div>
              <Users className="w-8 h-8 text-green-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-yellow-500 to-yellow-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-yellow-100 text-sm font-medium">Pending</p>
                <p className="text-3xl font-bold">{summary.pending}</p>
              </div>
              <Clock className="w-8 h-8 text-yellow-200" />
            </div>
          </div>

          <div className="bg-gradient-to-br from-purple-500 to-purple-600 p-6 rounded-xl text-white">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-purple-100 text-sm font-medium">Total Revenue</p>
                <p className="text-3xl font-bold">LKR {summary.totalRevenue.toLocaleString()}</p>
              </div>
              <TrendingUp className="w-8 h-8 text-purple-200" />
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
      <SearchFilter
        filters={filters}
        onFilterChange={handleFilterChange}
        onClearFilters={handleClearFilters}
        onSearchSchedule={handleSearchSchedule}
        onGeneratePDF={handleGeneratePDF}
        locations={locations}
      />

      {/* PDF Export */}
      <PDFExport
        routes={filteredRoutes}
        filters={filters}
        onGeneratePDF={handleGeneratePDF}
      />

      {/* Routes Table */}
      <div className="bg-white rounded-xl shadow-soft-lg border border-gray-100">
        <RouteTable
          routes={filteredRoutes}
          onEditRoute={handleEditRoute}
          onDeleteRoute={handleDeleteRoute}
          onRouteSelect={handleRouteSelect}
        />
      </div>

      {/* Add/Edit Route Modal */}
      <AddEditRouteModal
        isOpen={showModal}
        onClose={() => setShowModal(false)}
        route={selectedRoute}
        onSave={handleSaveRoute}
        isEditMode={isEditMode}
      />
    </div>
  );
};

export default NewDashboard;
