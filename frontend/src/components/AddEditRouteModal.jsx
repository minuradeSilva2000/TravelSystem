import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Bus, MapPin, Clock, Calendar, DollarSign, Save, AlertCircle } from 'lucide-react';
import { toast } from 'react-hot-toast';

const AddEditRouteModal = ({ 
  isOpen, 
  onClose, 
  route, 
  onSave, 
  isEditMode = false 
}) => {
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

  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isEditMode && route) {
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
    } else {
      // Reset form for add mode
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
    }
  }, [isEditMode, route, isOpen]);

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  const [errors, setErrors] = useState({});

  const validateForm = () => {
    const newErrors = {};
    
    // Required field validations
    if (!formData.routeName.trim()) {
      newErrors.routeName = 'Route name is required';
    }
    
    if (!formData.departureLocation.trim()) {
      newErrors.departureLocation = 'Departure location is required';
    }
    
    if (!formData.arrivalLocation.trim()) {
      newErrors.arrivalLocation = 'Arrival location is required';
    }
    
    if (!formData.departureTime) {
      newErrors.departureTime = 'Departure time is required';
    }
    
    if (!formData.arrivalTime) {
      newErrors.arrivalTime = 'Arrival time is required';
    }
    
    if (!formData.price || formData.price <= 0) {
      newErrors.price = 'Price must be greater than 0';
    }
    
    // Time validation: arrival should be after departure
    if (formData.departureTime && formData.arrivalTime) {
      const departure = new Date(`2000-01-01T${formData.departureTime}`);
      const arrival = new Date(`2000-01-01T${formData.arrivalTime}`);
      if (arrival <= departure) {
        newErrors.arrivalTime = 'Arrival time must be after departure time';
      }
    }
    
    // URL validation for bus image
    if (formData.busImageUrl && formData.busImageUrl.trim()) {
      try {
        new URL(formData.busImageUrl);
      } catch {
        newErrors.busImageUrl = 'Please enter a valid URL';
      }
    }
    
    // Location validation: should not be the same
    if (formData.departureLocation && formData.arrivalLocation && 
        formData.departureLocation.toLowerCase().trim() === formData.arrivalLocation.toLowerCase().trim()) {
      newErrors.arrivalLocation = 'Arrival location must be different from departure location';
    }
    
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) {
      return;
    }

    setLoading(true);
    
    try {
      await onSave(formData);
      onClose();
      toast.success(isEditMode ? 'Route updated successfully' : 'Route added successfully');
    } catch (error) {
      console.error('Error saving route:', error);
      toast.error('Failed to save route');
    } finally {
      setLoading(false);
    }
  };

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
    setErrors({});
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.9, opacity: 0 }}
            transition={{ duration: 0.3 }}
            className="bg-white rounded-2xl shadow-soft-lg max-w-4xl w-full max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-blue-700 text-white p-6">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-2xl font-bold mb-2">
                    {isEditMode ? 'Edit Route' : 'Add New Route'}
                  </h2>
                  <p className="text-blue-100">
                    {isEditMode ? 'Update route information' : 'Create a new bus route'}
                  </p>
                </div>
                <button
                  onClick={onClose}
                  className="text-white/80 hover:text-white transition-colors p-2 hover:bg-white/10 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Form */}
            <form onSubmit={handleSubmit} className="p-6">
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
                    onChange={handleInputChange}
                    required
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.routeName ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., Rajagiriya - SLIIT"
                  />
                  {errors.routeName && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.routeName}
                    </div>
                  )}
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
                    onChange={handleInputChange}
                    required
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.departureLocation ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., Rajagiriya"
                  />
                  {errors.departureLocation && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.departureLocation}
                    </div>
                  )}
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
                    onChange={handleInputChange}
                    required
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.arrivalLocation ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., SLIIT"
                  />
                  {errors.arrivalLocation && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.arrivalLocation}
                    </div>
                  )}
                </div>

                {/* Departure Time */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Clock className="inline w-4 h-4 mr-1" />
                    Departure Time *
                  </label>
                  <input
                    type="time"
                    name="departureTime"
                    value={formData.departureTime}
                    onChange={handleInputChange}
                    required
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.departureTime ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {errors.departureTime && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.departureTime}
                    </div>
                  )}
                </div>

                {/* Arrival Time */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Clock className="inline w-4 h-4 mr-1" />
                    Arrival Time *
                  </label>
                  <input
                    type="time"
                    name="arrivalTime"
                    value={formData.arrivalTime}
                    onChange={handleInputChange}
                    required
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.arrivalTime ? 'border-red-500' : 'border-gray-300'
                    }`}
                  />
                  {errors.arrivalTime && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.arrivalTime}
                    </div>
                  )}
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
                    onChange={handleInputChange}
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
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  >
                    <option value="Certified">Certified</option>
                    <option value="Pending">Pending</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>

                {/* Departure Date */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <Calendar className="inline w-4 h-4 mr-1" />
                    Departure Date
                  </label>
                  <input
                    type="date"
                    name="departureDate"
                    value={formData.departureDate}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                  />
                </div>

                {/* Price */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    <DollarSign className="inline w-4 h-4 mr-1" />
                    Price (LKR) *
                  </label>
                  <input
                    type="number"
                    name="price"
                    value={formData.price}
                    onChange={handleInputChange}
                    required
                    min="0"
                    step="50"
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.price ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="e.g., 1500"
                  />
                  {errors.price && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.price}
                    </div>
                  )}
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
                    onChange={handleInputChange}
                    className={`w-full px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 ${
                      errors.busImageUrl ? 'border-red-500' : 'border-gray-300'
                    }`}
                    placeholder="https://example.com/bus-image.jpg"
                  />
                  {errors.busImageUrl && (
                    <div className="flex items-center gap-1 mt-1 text-red-500 text-sm">
                      <AlertCircle className="w-4 h-4" />
                      {errors.busImageUrl}
                    </div>
                  )}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex justify-end gap-4 mt-8">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  Reset
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  <Save className="w-4 h-4" />
                  {loading ? 'Saving...' : (isEditMode ? 'Update Route' : 'Add Route')}
                </button>
              </div>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default AddEditRouteModal;
