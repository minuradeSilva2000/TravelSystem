import React from 'react';
import { Search, MapPin, Calendar, X } from 'lucide-react';

const SearchFilter = ({ 
  filters, 
  onFilterChange, 
  onClearFilters, 
  onSearchSchedule, 
  onGeneratePDF,
  locations 
}) => {
  return (
    <div className="bg-white p-4 rounded-xl shadow-soft-lg border border-gray-100 mb-6">
      <div className="flex flex-wrap gap-4 items-center">
        {/* Search Input */}
        <div className="flex-1 min-w-[200px]">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={filters.search}
              onChange={(e) => onFilterChange('search', e.target.value)}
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
              onChange={(e) => onFilterChange('from', e.target.value)}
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
              onChange={(e) => onFilterChange('to', e.target.value)}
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

        {/* Departure Date */}
        <div className="min-w-[160px]">
          <div className="relative">
            <Calendar className="absolute left-3 top-1/2 transform -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="date"
              value={filters.endDate}
              onChange={(e) => onFilterChange('endDate', e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2 ml-auto">
          {/* Clear Filters */}
          <button
            onClick={onClearFilters}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors flex items-center gap-2"
          >
            <X className="w-4 h-4" />
            Clear
          </button>

          {/* Search Schedule */}
          <button
            onClick={onSearchSchedule}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
          >
            <Calendar className="w-4 h-4" />
            Search
          </button>

          {/* Generate PDF */}
          <button
            onClick={onGeneratePDF}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors flex items-center gap-2"
          >
            <Calendar className="w-4 h-4" />
            PDF
          </button>
        </div>
      </div>
    </div>
  );
};

export default SearchFilter;
