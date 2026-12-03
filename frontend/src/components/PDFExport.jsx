import React from 'react';
import { Download, FileText } from 'lucide-react';

const PDFExport = ({ routes, filters, onGeneratePDF }) => {
  const getFilteredCount = () => {
    if (!routes) return 0;
    
    return routes.filter(route => {
      // Apply same filtering logic as in the main component
      if (filters.search) {
        const searchTerm = filters.search.toLowerCase();
        const matchesSearch = 
          route.routeName?.toLowerCase().includes(searchTerm) ||
          route.busId?.toLowerCase().includes(searchTerm) ||
          route.departureLocation?.toLowerCase().includes(searchTerm) ||
          route.arrivalLocation?.toLowerCase().includes(searchTerm);
        if (!matchesSearch) return false;
      }
      
      if (filters.from && route.departureLocation !== filters.from) return false;
      if (filters.to && route.arrivalLocation !== filters.to) return false;
      if (filters.endDate && route.departureDate !== filters.endDate) return false;
      
      return true;
    }).length;
  };

  const getSummaryStats = () => {
    const filteredRoutes = routes ? routes.filter(route => {
      if (filters.search) {
        const searchTerm = filters.search.toLowerCase();
        const matchesSearch = 
          route.routeName?.toLowerCase().includes(searchTerm) ||
          route.busId?.toLowerCase().includes(searchTerm) ||
          route.departureLocation?.toLowerCase().includes(searchTerm) ||
          route.arrivalLocation?.toLowerCase().includes(searchTerm);
        if (!matchesSearch) return false;
      }
      
      if (filters.from && route.departureLocation !== filters.from) return false;
      if (filters.to && route.arrivalLocation !== filters.to) return false;
      if (filters.endDate && route.departureDate !== filters.endDate) return false;
      
      return true;
    }) : [];

    const certified = filteredRoutes.filter(r => r.status?.toLowerCase() === 'certified').length;
    const pending = filteredRoutes.filter(r => r.status?.toLowerCase() === 'pending').length;
    const totalRevenue = filteredRoutes.reduce((sum, r) => sum + (parseFloat(r.price) || 0), 0);

    return {
      total: filteredRoutes.length,
      certified,
      pending,
      totalRevenue
    };
  };

  const stats = getSummaryStats();

  return (
    <div className="bg-white p-4 rounded-xl shadow-soft-lg border border-gray-100 mb-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-6">
          {/* Summary Stats */}
          <div className="flex items-center gap-4">
            <div className="text-center">
              <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
              <div className="text-sm text-gray-500">Routes</div>
            </div>
            
            <div className="text-center">
              <div className="text-2xl font-bold text-green-600">{stats.certified}</div>
              <div className="text-sm text-gray-500">Certified</div>
            </div>
            
            <div className="text-center">
              <div className="text-2xl font-bold text-yellow-600">{stats.pending}</div>
              <div className="text-sm text-gray-500">Pending</div>
            </div>
            
            <div className="text-center">
              <div className="text-2xl font-bold text-blue-600">LKR {stats.totalRevenue.toLocaleString()}</div>
              <div className="text-sm text-gray-500">Total Revenue</div>
            </div>
          </div>
        </div>

        {/* Export Button */}
        <button
          onClick={onGeneratePDF}
          className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors shadow-md hover:shadow-lg"
        >
          <Download className="w-5 h-5" />
          <span className="font-medium">Generate PDF Report</span>
        </button>
      </div>

      {/* Filter Information */}
      {(filters.search || filters.from || filters.to || filters.endDate) && (
        <div className="mt-4 pt-4 border-t border-gray-200">
          <div className="text-sm text-gray-600">
            <span className="font-medium">Active Filters:</span>
            {filters.search && <span className="ml-2 px-2 py-1 bg-blue-100 text-blue-800 rounded">Search: "{filters.search}"</span>}
            {filters.from && <span className="ml-2 px-2 py-1 bg-green-100 text-green-800 rounded">From: {filters.from}</span>}
            {filters.to && <span className="ml-2 px-2 py-1 bg-purple-100 text-purple-800 rounded">To: {filters.to}</span>}
            {filters.endDate && <span className="ml-2 px-2 py-1 bg-orange-100 text-orange-800 rounded">Date: {filters.endDate}</span>}
          </div>
        </div>
      )}
    </div>
  );
};

export default PDFExport;
