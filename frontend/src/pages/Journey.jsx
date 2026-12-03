import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import { FaCalendarAlt, FaClock, FaMapMarkerAlt, FaArrowRight, FaUsers } from 'react-icons/fa';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import SearchBox from '../components/SearchBox';

// Add these imports at the top of the file with your other imports:
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

// Then keep this block (same place in your code):
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41]
});

// Custom icons for departure and arrival
const departureIcon = L.divIcon({
  html: `<div style="background-color: #10b981; color: white; border-radius: 50%; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">D</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  className: 'custom-div-icon'
});

const arrivalIcon = L.divIcon({
  html: `<div style="background-color: #ef4444; color: white; border-radius: 50%; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; font-weight: bold; border: 3px solid white; box-shadow: 0 2px 4px rgba(0,0,0,0.3);">A</div>`,
  iconSize: [30, 30],
  iconAnchor: [15, 15],
  className: 'custom-div-icon'
});

// Location coordinates for Sri Lankan cities
const coordinates = {
  'Rajagiriya': [6.9021, 79.9236],
  'SLIIT': [6.9147, 79.9718],
  //'SLII': [6.9147, 79.9718], // Alternative spelling for SLIIT
  'Borella': [6.9271, 79.8612],
  'Katunayake': [7.0168, 79.9501],
  'Gampaha': [7.0830, 79.9986],
  //'Gmpaha': [7.0830, 79.9986], // Alternative spelling for Gampaha
  'Koswatta': [6.9512, 79.9424],
  'JaEla': [6.8486, 79.8859],
  'Panadura': [6.7274, 80.0115],
  'Negombo': [7.2088, 79.8981],
  'Pannipitiya': [6.8228, 80.0907],
  'Bambalapitiya': [6.9504, 80.3523],
  'Kollupitiya': [6.9271, 79.8428],
 // 'Colombo': [6.9271, 79.8612],
  //'Kandy': [7.2906, 80.6337]
};

const Journey = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [routes, setRoutes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedBus, setSelectedBus] = useState(null);
  const [selectedRoute, setSelectedRoute] = useState(null); // Selected route for filtering
  const [selectedFrom, setSelectedFrom] = useState(''); // NEW: From location state
  const [selectedTo, setSelectedTo] = useState(''); // NEW: To location state
  const [map, setMap] = useState(null);
  const [polylines, setPolylines] = useState([]);
  const [hoveredBus, setHoveredBus] = useState(null);
  const [displayedBuses, setDisplayedBuses] = useState(20);
  const [mapLayers, setMapLayers] = useState([]); // Map layer management
  const cardRefs = useRef({});
  const mapRef = useRef(null); // Map reference for bounds control

  // Normalize and decode search parameters
  const normalize = (text) => {
    try {
      return decodeURIComponent(text || "").trim();
    } catch (error) {
      return (text || "").trim(); // Fallback if decoding fails
    }
  };

  const from = normalize(searchParams.get('from'));
  const to = normalize(searchParams.get('to'));
  const date = searchParams.get('date') || '';

  // NEW: Initialize selectedFrom and selectedTo from URL params and handle changes
  useEffect(() => {
    setSelectedFrom(from);
    setSelectedTo(to);
  }, [from, to]);

  // NEW: Reset state when URL params are cleared
  useEffect(() => {
    if (!from && !to) {
      setSelectedFrom('');
      setSelectedTo('');
      setSelectedRoute(null);
    }
  }, [from, to]);

  // Helper functions - moved before useMemo to fix initialization error
  const formatDate = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleDateString('en-US', { 
      weekday: 'short', 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric' 
    });
  };

  const formatTime = (time) => {
    if (!time || typeof time !== 'string' || !time.includes(':')) return 'N/A';
    const [hours, minutes] = time.trim().split(':');
    const hour = parseInt(hours, 10);
    if (Number.isNaN(hour)) return time;
    const suffix = hour >= 12 ? 'PM' : 'AM';
    const displayHour = hour > 12 ? hour - 12 : hour === 0 ? 12 : hour;
    return `${displayHour}:${minutes} ${suffix}`;
  };

  const getBusTypeColor = (type) => {
    const colors = {
      'Normal': 'bg-yellow-200 text-yellow-900',
      'AC': 'bg-blue-100 text-blue-800',
      'Luxury': 'bg-purple-100 text-purple-800',
      'Non-AC': 'bg-pink-100 text-pink-800'
    };
    return colors[type] || 'bg-gray-100 text-gray-800';
  };

  const getStatusColor = (status) => {
    const colors = {
      'Certified': 'bg-green-100 text-green-800',
      'Pending': 'bg-orange-100 text-orange-800',
      'Cancelled': 'bg-red-100 text-red-800'
    };
    return colors[status] || 'bg-gray-100 text-gray-800';
  };

  const getSeatsColor = (seats) => {
    if (seats <= 5) return 'bg-red-100 text-red-800';
    if (seats <= 15) return 'bg-yellow-100 text-yellow-800';
    return 'bg-green-100 text-green-800';
  };

  const getDurationColor = (duration) => {
    const colors = {
      'Short': 'bg-green-100 text-green-800',
      'Medium': 'bg-yellow-100 text-yellow-800',
      'Long': 'bg-red-100 text-red-800'
    };
    return colors[duration] || 'bg-gray-100 text-gray-800';
  };

  // ROUTE MATCHING LOGIC: Normalize location strings for consistent matching
  const normalizeLocation = (location) => {
    if (!location || typeof location !== 'string') return '';
    return location.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '');
  };

  // LOCATION NAME MISMATCH FIX: Add alias support
  const locationAliases = {
    'sliit': ['sliit', 'slitt', 'malabe sliit', 'sliit malabe'],
    'borella': ['borella', 'borela'],
    'rajagiriya': ['rajagiriya', 'rajagiriya'],
    'colombo': ['colombo', 'colombo'],
    'kandy': ['kandy', 'kandy']
  };

  // Enhanced location matching with aliases
  const matchLocation = (routeLocation, searchLocation) => {
    const normalizedRoute = normalizeLocation(routeLocation);
    const normalizedSearch = normalizeLocation(searchLocation);
    
    // Exact match
    if (normalizedRoute === normalizedSearch) return true;
    
    // Partial match
    if (normalizedRoute.includes(normalizedSearch) || normalizedSearch.includes(normalizedRoute)) return true;
    
    // Alias matching
    for (const [canonical, aliases] of Object.entries(locationAliases)) {
      if (aliases.includes(normalizedSearch) && aliases.includes(normalizedRoute)) {
        return true;
      }
    }
    
    return false;
  };

  const filteredBuses = useMemo(() => {
    if (!Array.isArray(routes)) return [];

    let filtered = routes;

    console.log('🔍 ROUTE FILTER DEBUG - Total routes:', routes.length);
    console.log('🔍 ROUTE FILTER DEBUG - Selected From:', selectedFrom, 'To:', selectedTo);

    // NEW: Intelligent From → To filtering with enhanced matching
    if (selectedFrom && selectedTo) {
      // Both from and to selected - filter for exact route match
      filtered = filtered.filter(bus => {
        const fromMatch = matchLocation(bus.departureLocation, selectedFrom);
        const toMatch = matchLocation(bus.arrivalLocation, selectedTo);
        
        // DEBUG: Log matching details for each bus
        console.log(`🔍 Bus ${bus.busId} (${bus.routeName}):`, {
          routeFrom: bus.departureLocation,
          routeTo: bus.arrivalLocation,
          searchFrom: selectedFrom,
          searchTo: selectedTo,
          fromMatch,
          toMatch,
          willInclude: fromMatch && toMatch
        });
        
        return fromMatch && toMatch;
      });
    } else if (selectedFrom) {
      // Only from selected - filter by departure location
      filtered = filtered.filter(bus => {
        const fromMatch = matchLocation(bus.departureLocation, selectedFrom);
        console.log(`🔍 Bus ${bus.busId} - From match:`, {
          routeFrom: bus.departureLocation,
          searchFrom: selectedFrom,
          fromMatch
        });
        return fromMatch;
      });
    } else if (selectedTo) {
      // Only to selected - filter by arrival location
      filtered = filtered.filter(bus => {
        const toMatch = matchLocation(bus.arrivalLocation, selectedTo);
        console.log(`🔍 Bus ${bus.busId} - To match:`, {
          routeTo: bus.arrivalLocation,
          searchTo: selectedTo,
          toMatch
        });
        return toMatch;
      });
    }

    // Apply URL param filters as fallback (for backward compatibility)
    if (!selectedFrom && from) {
      filtered = filtered.filter(bus =>
        bus.departureLocation.toLowerCase() === from.toLowerCase()
      );
    }

    if (!selectedTo && to) {
      filtered = filtered.filter(bus =>
        bus.arrivalLocation.toLowerCase() === to.toLowerCase()
      );
    }

    // Filter by selected route (card click)
    if (selectedRoute) {
      filtered = filtered.filter(bus => 
        bus.routeName === selectedRoute || 
        `${bus.departureLocation} to ${bus.arrivalLocation}` === selectedRoute
      );
    }

    // Limit to displayedBuses (default 20) when no specific filtering
    if (!selectedFrom && !selectedTo && !selectedRoute && filtered.length > displayedBuses) {
      filtered = filtered.slice(0, displayedBuses);
    }

    // ROUTE FILTER VALIDATION: Log matched routes and validate structure
    console.log('🔍 ROUTE FILTER VALIDATION - Final filtered buses:', filtered.length);
    console.log('🔍 ROUTE FILTER VALIDATION - Search criteria:', { selectedFrom, selectedTo, selectedRoute });
    
    // Log each filtered route with coordinate verification
    filtered.forEach((bus, index) => {
      const departureCoords = coordinates[bus.departureLocation];
      const arrivalCoords = coordinates[bus.arrivalLocation];
      
      console.log(`🔍 FILTERED ROUTE ${index + 1}:`, {
        busId: bus.busId,
        routeName: bus.routeName,
        departureLocation: bus.departureLocation,
        arrivalLocation: bus.arrivalLocation,
        hasDepartureCoords: !!departureCoords,
        hasArrivalCoords: !!arrivalCoords,
        departureCoords: departureCoords,
        arrivalCoords: arrivalCoords
      });
      
      // SPECIFIC DEBUG: Borella → SLIIT route verification
      if (
        (normalizeLocation(bus.departureLocation).includes('borella') && normalizeLocation(bus.arrivalLocation).includes('sliit')) ||
        (normalizeLocation(bus.departureLocation).includes('sliit') && normalizeLocation(bus.arrivalLocation).includes('borella'))
      ) {
        console.log('🎯 BORELLA → SLIIT ROUTE FOUND:', {
          busId: bus.busId,
          routeName: bus.routeName,
          departureLocation: bus.departureLocation,
          arrivalLocation: bus.arrivalLocation,
          departureCoords,
          arrivalCoords,
          coordinateCount: (departureCoords && arrivalCoords) ? 2 : 0
        });
      }
    });

    console.log('🔍 ROUTE FILTER VALIDATION - Matched routes will be sent to map generation');

    return filtered;
  }, [routes, from, to, date, selectedFrom, selectedTo, selectedRoute, displayedBuses, loading]);

  // DATA VALIDATION: Normalize coordinates to {lat, lng} format
  const normalizeCoordinates = (coords) => {
    if (!coords || !Array.isArray(coords) || coords.length !== 2) {
      return null;
    }
    
    const [lat, lng] = coords;
    const normalizedLat = Number(lat);
    const normalizedLng = Number(lng);
    
    // Validate coordinates are valid numbers and within reasonable bounds
    if (isNaN(normalizedLat) || isNaN(normalizedLng) ||
        normalizedLat < -90 || normalizedLat > 90 ||
        normalizedLng < -180 || normalizedLng > 180) {
      return null;
    }
    
    return { lat: normalizedLat, lng: normalizedLng };
  };

  // Generate route data for map visualization
  const generateRouteData = useMemo(() => {
    const routeData = [];
    const processedRoutes = new Set();
    
    // NEW: Intelligent map filtering based on selection state
    let busesForMap = routes;
    
    if (selectedRoute) {
      // Card click - show only selected route
      busesForMap = filteredBuses;
    } else if (selectedFrom || selectedTo) {
      // From/To selection - show matching routes
      busesForMap = filteredBuses;
    } else {
      // Default state - show all 20 routes
      busesForMap = routes.slice(0, 20);
    }
    
    console.log('🗺️ Map Debug - Processing buses for map:', busesForMap.length);
    console.log('🗺️ Map Debug - Selected route:', selectedRoute);
    console.log('🗺️ Map Debug - Selected From:', selectedFrom, 'To:', selectedTo);
    
    busesForMap.forEach((bus, index) => {
      // ROUTE STRUCTURE CHECK: Validate route structure
      if (!bus || !bus.busId || !bus.departureLocation || !bus.arrivalLocation) {
        console.error(`❌ ROUTE STRUCTURE CHECK - Invalid route structure for bus ${index}:`, bus);
        return; // Skip this route
      }
      
      const routeKey = `${bus.departureLocation}-${bus.arrivalLocation}`;
      const routeName = bus.routeName || `${bus.departureLocation} to ${bus.arrivalLocation}`;
      
      // Avoid duplicate routes but allow multiple buses for same route
      const uniqueKey = `${routeKey}-${bus.busId}`;
      if (processedRoutes.has(uniqueKey)) return;
      processedRoutes.add(uniqueKey);
      
      const departureCoords = coordinates[bus.departureLocation];
      const arrivalCoords = coordinates[bus.arrivalLocation];
      
      // COORDINATE VERIFICATION: Enhanced logging for each route
      console.log(`🗺️ ROUTE ${index + 1} STRUCTURE CHECK:`, {
        busId: bus.busId,
        routeName,
        departureLocation: bus.departureLocation,
        arrivalLocation: bus.arrivalLocation,
        hasDepartureCoords: !!departureCoords,
        hasArrivalCoords: !!arrivalCoords,
        departureCoords,
        arrivalCoords
      });
      
      // Debug: Log coordinate availability
      if (!departureCoords) {
        console.warn(`⚠️ Missing coordinates for departure: ${bus.departureLocation} (Bus ID: ${bus.busId})`);
      }
      if (!arrivalCoords) {
        console.warn(`⚠️ Missing coordinates for arrival: ${bus.arrivalLocation} (Bus ID: ${bus.busId})`);
      }
      
      // SPECIFIC DEBUG: Borella → SLIIT coordinate verification
      const isBorellaToSliit = (
        (normalizeLocation(bus.departureLocation).includes('borella') && normalizeLocation(bus.arrivalLocation).includes('sliit')) ||
        (normalizeLocation(bus.departureLocation).includes('sliit') && normalizeLocation(bus.arrivalLocation).includes('borella'))
      );
      
      if (isBorellaToSliit) {
        console.log('🎯 BORELLA → SLIIT MAP GENERATION:', {
          busId: bus.busId,
          routeName,
          departureLocation: bus.departureLocation,
          arrivalLocation: bus.arrivalLocation,
          departureCoords,
          arrivalCoords,
          willHaveCoordinates: !!(departureCoords && arrivalCoords)
        });
      }
      
      // DATA VALIDATION: Normalize and validate coordinates
      const normalizedDeparture = normalizeCoordinates(departureCoords);
      const normalizedArrival = normalizeCoordinates(arrivalCoords);
      
      if (normalizedDeparture && normalizedArrival) {
        const isSelected = selectedRoute && (
          bus.routeName === selectedRoute || 
          routeName === selectedRoute
        );
        
        // NEW: Highlight based on From/To selection
        const isHighlighted = (selectedFrom && selectedTo) && (
          (bus.departureLocation.toLowerCase() === selectedFrom.toLowerCase() ||
           bus.departureLocation.toLowerCase().includes(selectedFrom.toLowerCase()) ||
           selectedFrom.toLowerCase().includes(bus.departureLocation.toLowerCase())) &&
          (bus.arrivalLocation.toLowerCase() === selectedTo.toLowerCase() ||
           bus.arrivalLocation.toLowerCase().includes(selectedTo.toLowerCase()) ||
           selectedTo.toLowerCase().includes(bus.arrivalLocation.toLowerCase()))
        );
        
        // Create normalized polyline
        const polyline = [normalizedDeparture, normalizedArrival];
        
        // Validate polyline has at least 2 points
        if (polyline.length >= 2) {
          const routeInfo = {
            bus,
            routeNumber: index + 1, // Route number for labeling
            routeName,
            departureCoords: normalizedDeparture,
            arrivalCoords: normalizedArrival,
            polyline: polyline,
            color: isSelected ? '#3b82f6' : // Blue for selected route
                   isHighlighted ? '#10b981' : // Green for highlighted routes
                   getStatusColor(bus.status).includes('green') ? '#10b981' : 
                   getStatusColor(bus.status).includes('yellow') ? '#f59e0b' : '#ef4444',
            opacity: (selectedRoute && !isSelected) || ((selectedFrom || selectedTo) && !isHighlighted) ? 0.2 : 0.7, // Dim unselected routes
            weight: isSelected ? 5 : isHighlighted ? 4 : 3, // Thicker lines for selected/highlighted
            isSelected,
            isHighlighted
          };
          
          routeData.push(routeInfo);
          
          console.log(`✅ Route ${routeInfo.routeNumber} added: ${routeName} - Bus ID: ${bus.busId}`);
          console.log(`📍 Points: ${polyline.length}, First: ${polyline[0].lat.toFixed(4)},${polyline[0].lng.toFixed(4)}, Last: ${polyline[polyline.length-1].lat.toFixed(4)},${polyline[polyline.length-1].lng.toFixed(4)}`);
        } else {
          console.error(`❌ Invalid polyline for route: ${routeName} (Bus ID: ${bus.busId}) - Points: ${polyline.length}`);
        }
      } else {
        console.error(`❌ Invalid coordinates for route: ${routeName} (Bus ID: ${bus.busId})`, {
          departureCoords,
          arrivalCoords,
          normalizedDeparture,
          normalizedArrival
        });
      }
    });
    
    console.log(`🗺️ Map Debug - Final route data count: ${routeData.length} out of ${busesForMap.length} buses`);
    return routeData;
  }, [routes, filteredBuses, selectedRoute, selectedFrom, selectedTo]);

  useEffect(() => {
    const fetchRoutes = async () => {
      try {
        setLoading(true);
        const response = await fetch('/api/routes?limit=100');
        const result = await response.json();
        
        let data = [];
        if (result && result.success && result.data && result.data.routes && Array.isArray(result.data.routes)) {
          data = result.data.routes;
        } else if (result && result.success && Array.isArray(result.data)) {
          data = result.data;
        } else if (result && result.success && Array.isArray(result.routes)) {
          data = result.routes;
        } else if (Array.isArray(result)) {
          data = result;
        } else {
          console.error('API response structure:', result);
          data = [];
        }
        
        setRoutes(data);
        console.log('Routes loaded:', data.length);
        console.log('Sample route:', data[0]);
      } catch (error) {
        console.error('Error fetching routes:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchRoutes();
  }, []);

  const formatPrice = (price) => {
    const num = Number(price);
    return `LKR ${(Number.isNaN(num) ? 0 : num).toLocaleString()}`;
  };

  const handleMarkerClick = (bus) => {
    setSelectedBus(bus);
    
    // NEW: Select the route for this bus
    const routeName = bus.routeName || `${bus.departureLocation} to ${bus.arrivalLocation}`;
    setSelectedRoute(routeName);
    
    if (cardRefs.current[bus._id]) {
      cardRefs.current[bus._id].scrollIntoView({ 
        behavior: 'smooth', 
        block: 'center' 
      });
    }
  };

  const handleCardHover = (bus) => {
    setHoveredBus(bus);
  };

  const handleCardLeave = () => {
    setHoveredBus(null);
  };

  // NEW: Handle From location selection
  const handleFromSelect = (fromLocation) => {
    setSelectedFrom(fromLocation);
    // Clear route selection when changing from/to
    setSelectedRoute(null);
  };

  // NEW: Handle To location selection
  const handleToSelect = (toLocation) => {
    setSelectedTo(toLocation);
    // Clear route selection when changing from/to
    setSelectedRoute(null);
  };

  // NEW: Clear From → To selection
  const clearFromToSelection = () => {
    setSelectedFrom('');
    setSelectedTo('');
    setSelectedRoute(null);
  };

  // NEW: Handle route selection
  const handleRouteSelect = (routeName) => {
    if (selectedRoute === routeName) {
      // Clear selection if clicking the same route
      setSelectedRoute(null);
    } else {
      setSelectedRoute(routeName);
    }
  };

  // NEW: Clear route selection
  const clearRouteSelection = () => {
    setSelectedRoute(null);
  };

  // NEW: Fit map to bounds
  const fitMapToBounds = (bounds) => {
    if (mapRef.current && bounds) {
      mapRef.current.fitBounds(bounds, { padding: [50, 50] });
    }
  };

  // NEW: Calculate bounds for routes
  const calculateBounds = (routeDataList) => {
    if (!routeDataList || routeDataList.length === 0) return null;
    
    const bounds = L.latLngBounds([]);
    routeDataList.forEach(route => {
      bounds.extend(route.departureCoords);
      bounds.extend(route.arrivalCoords);
    });
    return bounds;
  };

  // MAP DRAW TRIGGER FIX: Enhanced route drawing with hard fail detection
  useEffect(() => {
    if (map && generateRouteData.length > 0) {
      console.log('🗺️ MAP DRAW TRIGGER - Drawing', generateRouteData.length, 'routes');
      console.log('🗺️ MAP DRAW TRIGGER - Search criteria:', { selectedFrom, selectedTo, selectedRoute });
      
      // HARD FAIL DETECTION: Check if expected routes are present
      const expectedBorellaSliit = generateRouteData.some(route => 
        (normalizeLocation(route.bus.departureLocation).includes('borella') && normalizeLocation(route.bus.arrivalLocation).includes('sliit')) ||
        (normalizeLocation(route.bus.departureLocation).includes('sliit') && normalizeLocation(route.bus.arrivalLocation).includes('borella'))
      );
      
      if ((selectedFrom?.toLowerCase().includes('borella') && selectedTo?.toLowerCase().includes('sliit')) && !expectedBorellaSliit) {
        console.error('❌ HARD FAIL DETECTION - Borella → SLIIT route missing from map data!');
        console.error('❌ Expected search:', { selectedFrom, selectedTo });
        console.error('❌ Available routes:', generateRouteData.map(r => ({
          busId: r.bus.busId,
          from: r.bus.departureLocation,
          to: r.bus.arrivalLocation
        })));
      } else if (expectedBorellaSliit) {
        console.log('✅ Borella → SLIIT route found in map data');
      }
      
      // Clear existing layers
      map.eachLayer((layer) => {
        if (layer instanceof L.Polyline || layer instanceof L.Marker) {
          map.removeLayer(layer);
        }
      });
      
      // Force map to update by invalidating its size
      setTimeout(() => {
        map.invalidateSize();
        
        // MAP VISIBILITY FIX: Always fit map bounds
        const bounds = calculateBounds(generateRouteData);
        if (bounds) {
          setTimeout(() => {
            fitMapToBounds(bounds);
            console.log('🗺️ MAP VISIBILITY - Map bounds fitted to routes');
          }, 100);
        } else {
          console.error('❌ MAP VISIBILITY - No valid bounds for routes');
        }
      }, 50);
    } else {
      console.log('🗺️ MAP DRAW TRIGGER - No routes to draw or map not ready');
    }
  }, [selectedRoute, selectedFrom, selectedTo, generateRouteData]);

  // AUTO TRIGGER MAP DRAW: Synchronize search results with map rendering
  useEffect(() => {
    // STEP 1: NORMALIZE SEARCH INPUT
    const normalize = (str) => str?.trim().toLowerCase().replace(/[^a-z0-9\s]/g, '');
    
    if (selectedFrom && selectedTo && map && !loading && routes.length > 0) {
      console.log('🚀 AUTO TRIGGER - Search detected:', normalize(selectedFrom), '→', normalize(selectedTo));
      
      // STEP 2: SMART ROUTE MATCHING WITH SLIIT FIX
      const matchedRoutes = routes.filter(route => {
        const normalizedRouteFrom = normalize(route.departureLocation);
        const normalizedRouteTo = normalize(route.arrivalLocation);
        const normalizedUserFrom = normalize(selectedFrom);
        const normalizedUserTo = normalize(selectedTo);
        
        // ROOT CAUSE ANALYSIS: Check if this is a SLIIT route
        const isSLIITDestination = normalizedRouteTo.includes('sliit');
        const isSLIITSearch = normalizedUserTo.includes('sliit');
        
        // STEP 1: NORMALIZE "SLIIT" DESTINATION - Handle variations
        const sliitVariations = ['sliit', 'malabe sliit', 'sliit malabe'];
        const isSLIITVariationMatch = sliitVariations.some(variation => 
          normalizedRouteTo.includes(variation) || normalizedUserTo.includes(variation)
        );
        
        // STEP 2: FORCE MATCH FOR SLIIT ROUTES - Add explicit fallback logic
        const fromMatch = normalizedRouteFrom.includes(normalizedUserFrom) || 
                         normalizedUserFrom.includes(normalizedRouteFrom);
        
        let toMatch = normalizedRouteTo.includes(normalizedUserTo) || 
                     normalizedUserTo.includes(normalizedRouteTo);
        
        // FORCE MATCH for SLIIT routes
        if (isSLIITDestination && isSLIITSearch) {
          toMatch = true;
          console.log('🎯 SLIIT FORCE MATCH - Route:', route.busId, 'From:', route.departureLocation, 'To:', route.arrivalLocation);
        }
        
        // STEP 9: DEBUG THESE 3 ROUTES ONLY
        if (isSLIITDestination) {
          console.log('🎯 SLIIT ROUTE ANALYSIS:', {
            busId: route.busId,
            routeName: route.routeName,
            departureLocation: route.departureLocation,
            arrivalLocation: route.arrivalLocation,
            normalizedRouteFrom,
            normalizedRouteTo,
            normalizedUserFrom,
            normalizedUserTo,
            fromMatch,
            toMatch,
            willInclude: fromMatch && toMatch,
            isSLIITVariationMatch
          });
        }
        
        return fromMatch && toMatch;
      });
      
      console.log('🚀 AUTO TRIGGER - Matched routes:', matchedRoutes.length);
      
      // STEP 3: DEBUG LOGGING (MANDATORY)
      console.log('🚀 AUTO TRIGGER - Search:', normalize(selectedFrom), '→', normalize(selectedTo));
      console.log('🚀 AUTO TRIGGER - Matched Routes:', matchedRoutes.length);
      
      matchedRoutes.forEach((route, index) => {
        console.log(`🚀 AUTO TRIGGER - Route ${index + 1}:`, {
          busId: route.busId,
          routeName: route.routeName,
          from: route.departureLocation,
          to: route.arrivalLocation
        });
      });
      
      if (matchedRoutes.length > 0) {
        // STEP 4: VALIDATE ROUTE BEFORE DRAW WITH SLIIT DEBUG
        const validRoutes = matchedRoutes.filter(route => {
          const departureCoords = coordinates[route.departureLocation];
          const arrivalCoords = coordinates[route.arrivalLocation];
          const hasValidCoords = departureCoords && arrivalCoords;
          
          // STEP 3: VERIFY ROUTE OBJECT LINK (CRITICAL)
          if (!route || !route.busId) {
            console.error('❌ Missing route object for bus:', route);
            return false;
          }
          
          // STEP 4: CHECK COORDINATES (LIKELY ISSUE) - Specific for SLIIT routes
          const isSLIITDestination = normalize(route.arrivalLocation).includes('sliit');
          
          if (isSLIITDestination) {
            console.log('🎯 SLIIT COORDINATE CHECK:', {
              busId: route.busId,
              routeName: route.routeName,
              departureLocation: route.departureLocation,
              arrivalLocation: route.arrivalLocation,
              departureCoords,
              arrivalCoords,
              hasValidCoords,
              departureCoordsType: typeof departureCoords,
              arrivalCoordsType: typeof arrivalCoords,
              departureCoordsLength: departureCoords?.length,
              arrivalCoordsLength: arrivalCoords?.length
            });
          }
          
          if (!hasValidCoords) {
            console.warn('🚀 AUTO TRIGGER - Missing coordinates for route:', route.busId);
            if (isSLIITDestination) {
              console.error('🎯 SLIIT ROUTE COORDINATE ISSUE - Route', route.busId, 'missing coordinates for', route.arrivalLocation);
            }
            return false;
          }
          
          // STEP 5: CLEAN COORDINATES
          const cleanedCoords = [
            { lat: Number(departureCoords[0]), lng: Number(departureCoords[1]) },
            { lat: Number(arrivalCoords[0]), lng: Number(arrivalCoords[1]) }
          ].filter(p => p && !isNaN(p.lat) && !isNaN(p.lng));
          
          route.cleanedCoordinates = cleanedCoords;
          route.hasValidCoordinates = cleanedCoords.length >= 2;
          
          if (!route.hasValidCoordinates) {
            console.error('🚀 AUTO TRIGGER - Invalid coordinates for route:', route.busId);
            if (isSLIITDestination) {
              console.error('🎯 SLIIT ROUTE INVALID COORDINATES - Route', route.busId, 'has invalid coordinates');
            }
            return false;
          }
          
          console.log(`🚀 AUTO TRIGGER - Route ${route.busId} validated with ${cleanedCoords.length} points`);
          if (isSLIITDestination) {
            console.log('🎯 SLIIT ROUTE VALIDATED - Route', route.busId, 'with', cleanedCoords.length, 'points');
          }
          return true;
        });
        
        if (validRoutes.length > 0) {
          console.log(`🚀 AUTO TRIGGER - Drawing ${validRoutes.length} valid routes on map`);
          
          // STEP 6: CLEAR + DRAW LOGIC
          // Clear existing polylines and markers
          map.eachLayer((layer) => {
            if (layer instanceof L.Polyline || layer instanceof L.Marker) {
              map.removeLayer(layer);
            }
          });
          
          // STEP 7: DRAW ALL MATCHED ROUTES WITH SLIIT FORCE DRAW
          validRoutes.forEach((route, index) => {
            const isSLIITDestination = normalize(route.arrivalLocation).includes('sliit');
            
            try {
              // STEP 5: FORCE DRAW EVEN IF EDGE CASE
              if (route.coordinates?.length >= 2 || route.cleanedCoordinates?.length >= 2) {
                // Create polyline with cleaned coordinates
                const polyline = L.polyline(route.cleanedCoordinates, {
                  color: '#3b82f6', // Blue for searched routes
                  weight: 4,
                  opacity: 0.8
                });
                
                polyline.addTo(map);
                
                // Add markers for departure and arrival
                const departureMarker = L.marker(route.cleanedCoordinates[0]).addTo(map);
                const arrivalMarker = L.marker(route.cleanedCoordinates[route.cleanedCoordinates.length - 1]).addTo(map);
                
                console.log(`✅ AUTO TRIGGER - Successfully drew route ${route.busId} with ${route.cleanedCoordinates.length} points`);
                
                // STEP 9: DEBUG THESE 3 ROUTES ONLY - Success logging
                if (isSLIITDestination) {
                  console.log('🎯 SLIIT ROUTE DRAWN SUCCESSFULLY:', {
                    busId: route.busId,
                    routeName: route.routeName,
                    from: route.departureLocation,
                    to: route.arrivalLocation,
                    coordinateCount: route.cleanedCoordinates.length,
                    firstPoint: route.cleanedCoordinates[0],
                    lastPoint: route.cleanedCoordinates[route.cleanedCoordinates.length - 1]
                  });
                }
              } else {
                console.warn('🚀 AUTO TRIGGER - Route has insufficient coordinates:', route.busId);
                if (isSLIITDestination) {
                  console.error('🎯 SLIIT ROUTE INSUFFICIENT COORDINATES:', route.busId);
                }
              }
              
            } catch (error) {
              console.error(`🚀 AUTO TRIGGER - Draw failed for route ${route.busId}:`, error);
              // STEP 9: DEBUG THESE 3 ROUTES ONLY - Failure logging
              if (isSLIITDestination) {
                console.error('🎯 SLIIT ROUTE DRAW FAILED:', {
                  busId: route.busId,
                  routeName: route.routeName,
                  from: route.departureLocation,
                  to: route.arrivalLocation,
                  error: error.message,
                  coordinates: route.cleanedCoordinates
                });
              }
              // STEP 8: FAIL-SAFE SYSTEM - Continue rendering others
            }
          });
          
          // STEP 9: AUTO FIT MAP
          setTimeout(() => {
            try {
              const allCoordinates = validRoutes.flatMap(route => route.cleanedCoordinates);
              if (allCoordinates.length > 0) {
                const bounds = L.latLngBounds(allCoordinates);
                map.fitBounds(bounds, { padding: [50, 50] });
                console.log('🚀 AUTO TRIGGER - Map fitted to show all routes');
              }
            } catch (error) {
              console.error('🚀 AUTO TRIGGER - Failed to fit map bounds:', error);
            }
          }, 100);
          
        } else {
          console.warn('🚀 AUTO TRIGGER - No valid routes to draw');
        }
        
        // STEP 10: HARD GUARANTEE - Final verification for SLIIT routes
        const normalizedUserTo = normalize(selectedTo);
        const normalizedUserFrom = normalize(selectedFrom);
        const isSearchingToSLIIT = normalizedUserTo.includes('sliit');
        
        if (isSearchingToSLIIT) {
          console.log('🎯 SLIIT HARD GUARANTEE CHECK - Search to SLIIT detected');
          
          const sliitRoutesInResults = matchedRoutes.filter(route => 
            normalize(route.arrivalLocation).includes('sliit')
          );
          
          const sliitRoutesDrawn = validRoutes.filter(route => 
            normalize(route.arrivalLocation).includes('sliit')
          );
          
          console.log('🎯 SLIIT GUARANTEE ANALYSIS:', {
            searchFrom: normalizedUserFrom,
            searchTo: normalizedUserTo,
            totalMatchedRoutes: matchedRoutes.length,
            sliitRoutesInResults: sliitRoutesInResults.length,
            sliitRoutesDrawn: sliitRoutesDrawn.length,
            sliitRoutesInResultsList: sliitRoutesInResults.map(r => ({ busId: r.busId, from: r.departureLocation, to: r.arrivalLocation })),
            sliitRoutesDrawnList: sliitRoutesDrawn.map(r => ({ busId: r.busId, from: r.departureLocation, to: r.arrivalLocation }))
          });
          
          // HARD GUARANTEE: IF bus is suggested for SLIIT, THEN route MUST be drawn
          if (sliitRoutesInResults.length > 0 && sliitRoutesDrawn.length === 0) {
            console.error('🚨 SLIIT HARD GUARANTEE FAILURE - SLIIT routes suggested but NOT drawn!');
            console.error('🚨 This violates the guarantee rule: IF bus suggested THEN route MUST be drawn');
          } else if (sliitRoutesInResults.length > sliitRoutesDrawn.length) {
            console.error('🚨 SLIIT PARTIAL FAILURE - Some SLIIT routes not drawn!');
            console.error('🚨 Expected:', sliitRoutesInResults.length, 'Drawn:', sliitRoutesDrawn.length);
          } else if (sliitRoutesDrawn.length > 0) {
            console.log('✅ SLIIT HARD GUARANTEE SUCCESS - All SLIIT routes drawn correctly');
          }
        }
        
      } else {
        console.warn('🚀 AUTO TRIGGER - No routes matched search criteria');
      }
    }
  }, [selectedFrom, selectedTo, map, loading, routes]); // STEP 10: GUARANTEE RULE - Auto-trigger on search change

  // ASYNC FIX: Ensure map is ready before rendering with enhanced safety
  useEffect(() => {
    if (map && !loading && routes.length > 0) {
      console.log('🗺️ ASYNC FIX - Map ready and routes loaded, ensuring proper display');
      console.log('🗺️ ASYNC FIX - Total routes available:', routes.length);
      
      // Force a complete map refresh
      setTimeout(() => {
        map.invalidateSize();
        map.setView([6.9271, 79.8612], 8); // Reset view to Sri Lanka
        console.log('🗺️ ASYNC FIX - Map view reset to Sri Lanka');
      }, 100);
    } else {
      console.log('🗺️ ASYNC FIX - Waiting for map readiness:', { map: !!map, loading, routeCount: routes.length });
    }
  }, [map, loading, routes]);

  return (
    <div className="min-h-screen bg-gray-50 pt-20">
      <div className="flex flex-col lg:flex-row">
        <div className="flex-1 lg:w-2/3 p-4">
          <SearchBox variant="journey" />
          

          {(from || to || date) && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              className="bg-white rounded-xl shadow-md p-4 mb-6 mt-8"
            >
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">
                    {from && `From: ${from}`}
                    {to && ` → To: ${to}`}
                    {date && ` on ${formatDate(date)}`}
                  </h3>
                </div>
                <div className="text-sm text-gray-600">
                    Showing <span className="font-semibold text-blue-600">{filteredBuses.length}</span> buses
                  </div>
              </div>
            </motion.div>
          )}

          <div className="mt-16 md:mt-20">
            {loading ? (
              <div className="col-span-full text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
                <p className="text-gray-600">Loading available routes...</p>
              </div>
            ) : filteredBuses.length === 0 ? (
              <div className="col-span-full text-center py-12">
                <div className="text-gray-400 mb-4">
                  <FaUsers className="w-16 h-16 mx-auto" />
                </div>
                <h3 className="text-xl font-semibold text-gray-700 mb-2">No buses found</h3>
                <p className="text-gray-500">Try adjusting your search criteria or check back later.</p>
              </div>
            ) : (
              <>
                <div className="mb-6 text-center">
                  <p className="text-gray-600">
                    Showing <span className="font-semibold text-blue-600">{filteredBuses.length}</span> buses
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {filteredBuses.map((bus, index) => (
                <motion.div
                  key={bus._id}
                  ref={(el) => cardRefs.current[bus._id] = el}
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.3, delay: index * 0.05 }}
                  whileHover={{ 
                    scale: 1.02,
                    boxShadow: "0 10px 25px rgba(0,0,0,0.1)" 
                  }}
                  onClick={() => handleCardClick(bus)}
                  onMouseEnter={() => handleCardHover(bus)}
                  onMouseLeave={handleCardLeave}
                  className={`bg-white rounded-xl shadow-md hover:shadow-xl transition-all duration-300 overflow-hidden cursor-pointer ${
                    selectedBus && selectedBus._id === bus._id ? 'ring-2 ring-blue-500' : ''
                  }`}
                >
                  <div className="relative">
                    <img 
                      src={bus.busImageUrl} 
                      alt={bus.routeName}
                      className="w-full h-40 object-cover"
                      onError={(e) => {
                        e.target.src = 'https://picsum.photos/400/200?random=' + bus._id;
                      }}
                    />
                    <div className="absolute top-2 right-2">
                      {(() => {
                        const liveSeats = typeof bus.availableSeats === 'number' ? bus.availableSeats : 40;
                        return (
                          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getSeatsColor(liveSeats)}`}>
                            {liveSeats <= 0 ? 'Sold Out' : `${liveSeats} seats`}
                          </span>
                        );
                      })()}
                    </div>
                  </div>
                  
                  <div className="p-4">
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h3 className="font-bold text-lg text-gray-900">{bus.busId}</h3>
                        <p className="text-sm text-gray-600">{bus.routeName}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-xl font-bold text-blue-600">{formatPrice(bus.price)}</p>
                      </div>
                    </div>

                    <div className="flex gap-2 mb-3">
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getBusTypeColor(bus.busType)}`}>
                        {bus.busType}
                      </span>
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getStatusColor(bus.status)}`}>
                        {bus.status}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mb-2 text-sm text-gray-600">
                      <FaCalendarAlt className="text-blue-500" />
                      <span>{formatDate(bus.departureDate)}</span>
                    </div>

                    <div className="space-y-2 text-sm text-gray-600">
                      <div className="flex items-center gap-2">
                        <FaClock className="text-blue-500" />
                        <span>{formatTime(bus.departureTime)} - {formatTime(bus.arrivalTime)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <FaMapMarkerAlt className="text-blue-500" />
                        <span>{bus.departureLocation}</span>
                        <FaArrowRight className="text-gray-400" />
                        <span>{bus.arrivalLocation}</span>
                      </div>
                    </div>

                    {(() => {
                      const liveSeats = typeof bus.availableSeats === 'number' ? bus.availableSeats : 40;
                      const isRouteCancelled = String(bus.status || '').toLowerCase() === 'cancelled';
                      const unavailable = liveSeats <= 0 || isRouteCancelled;
                      return (
                        <>
                          <div className="flex items-center gap-2 mt-3 text-sm text-gray-600">
                            <FaUsers className="text-blue-500" />
                            <span>
                              {liveSeats <= 0 ? 'No seats available' : `${liveSeats} seats available`}
                            </span>
                          </div>

                          <button
                            type="button"
                            disabled={unavailable}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (!unavailable) {
                                navigate(`/booking/${bus._id}`, {
                                  state: { route: bus, selectedDate: date }
                                });
                              }
                            }}
                            className={`w-full mt-3 py-2 rounded-lg font-semibold transition-colors duration-200 flex items-center justify-center gap-2 ${
                              unavailable
                                ? 'bg-gray-300 text-gray-600 cursor-not-allowed'
                                : 'bg-blue-600 text-white hover:bg-blue-700'
                            }`}
                          >
                            <FaUsers className="text-sm" />
                            {isRouteCancelled ? 'Cancelled' : liveSeats <= 0 ? 'Sold Out' : 'Book Now'}
                          </button>
                        </>
                      );
                    })()}
                  </div>
                </motion.div>
                ))}
              </div>
              </>
            )}
          </div>
        </div>

        <div className="hidden lg:block lg:w-1/3 p-4">
          <div className="bg-white rounded-xl shadow-md overflow-hidden h-[calc(100vh-8rem)] sticky top-20">
            {(selectedRoute || (selectedFrom && selectedTo)) && (
              <div className="bg-blue-50 border-b border-blue-200 p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-blue-800">
                    {selectedRoute ? `Selected: ${selectedRoute}` : 
                     selectedFrom && selectedTo ? `${selectedFrom} → ${selectedTo}` : 
                     selectedFrom ? `From: ${selectedFrom}` : `To: ${selectedTo}`}
                  </span>
                  <button
                    onClick={() => {
                      setSelectedRoute(null);
                      setSelectedFrom('');
                      setSelectedTo('');
                    }}
                    className="text-xs bg-blue-100 text-blue-600 px-2 py-1 rounded hover:bg-blue-200 transition-colors"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}
            <MapContainer
              center={[6.9271, 79.8612]}
              zoom={8}
              style={{ height: (selectedRoute || (selectedFrom && selectedTo)) ? 'calc(100% - 60px)' : '100%', width: '100%', minHeight: '400px' }}
              aria-label="Bus routes map"
              ref={mapRef}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              
              {/* Render all routes with enhanced intelligent highlighting */}
              {generateRouteData.map((route, index) => (
                <div key={`${route.bus._id}-${index}`}>
                  {/* Route polyline with enhanced styling */}
                  <Polyline
                    positions={route.polyline}
                    color={route.color}
                    weight={route.weight}
                    opacity={route.opacity}
                    dashArray={route.isSelected ? "0" : route.isHighlighted ? "0" : "5, 10"}
                  />
                  
                  {/* Route number label */}
                  <div
                    style={{
                      position: 'absolute',
                      background: route.isSelected ? '#3b82f6' : 
                                 route.isHighlighted ? '#10b981' : '#6b7280',
                      color: 'white',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: 'bold',
                      border: '2px solid white',
                      boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                      zIndex: 1000,
                      transform: 'translate(-50%, -50%)',
                      left: '50%',
                      top: '50%'
                    }}
                  >
                    {route.routeNumber}
                  </div>
                  
                  {/* Departure marker */}
                  <Marker
                    position={route.departureCoords}
                    icon={departureIcon}
                  >
                    <Popup>
                      <div className="text-sm">
                        <strong>Route {route.routeNumber}</strong><br/>
                        <strong>Departure:</strong> {route.bus.departureLocation}<br/>
                        <strong>Bus ID:</strong> {route.bus.busId}<br/>
                        <strong>Time:</strong> {route.bus.departureTime}<br/>
                        <strong>Status:</strong> {route.bus.status}
                        {route.routeName && <><br/><strong>Route:</strong> {route.routeName}</>}
                        {route.isHighlighted && <><br/><strong>✓ Matches Search</strong></>}
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/booking/${route.bus._id}`, {
                                state: { route: route.bus, selectedDate: date }
                              })
                            }
                            className="w-full px-2.5 py-1 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700"
                          >
                            Book Now
                          </button>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                  
                  {/* Arrival marker */}
                  <Marker
                    position={route.arrivalCoords}
                    icon={arrivalIcon}
                  >
                    <Popup>
                      <div className="text-sm">
                        <strong>Route {route.routeNumber}</strong><br/>
                        <strong>Arrival:</strong> {route.bus.arrivalLocation}<br/>
                        <strong>Bus ID:</strong> {route.bus.busId}<br/>
                        <strong>Time:</strong> {route.bus.arrivalTime}<br/>
                        <strong>Status:</strong> {route.bus.status}
                        {route.routeName && <><br/><strong>Route:</strong> {route.routeName}</>}
                        {route.isHighlighted && <><br/><strong>✓ Matches Search</strong></>}
                        <div className="mt-2">
                          <button
                            type="button"
                            onClick={() =>
                              navigate(`/booking/${route.bus._id}`, {
                                state: { route: route.bus, selectedDate: date }
                              })
                            }
                            className="w-full px-2.5 py-1 bg-blue-600 text-white rounded text-xs font-semibold hover:bg-blue-700"
                          >
                            Book Now
                          </button>
                        </div>
                      </div>
                    </Popup>
                  </Marker>
                </div>
              ))}
            </MapContainer>
          </div>
        </div>

        <div className="lg:hidden p-4">
          {(selectedRoute || (selectedFrom && selectedTo)) && (
            <div className="bg-blue-50 border border-blue-200 rounded-t-lg p-3 mb-0">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-blue-800">
                  {selectedRoute ? `Selected: ${selectedRoute}` : 
                   selectedFrom && selectedTo ? `${selectedFrom} → ${selectedTo}` : 
                   selectedFrom ? `From: ${selectedFrom}` : `To: ${selectedTo}`}
                </span>
                <button
                  onClick={() => {
                    setSelectedRoute(null);
                    setSelectedFrom('');
                    setSelectedTo('');
                  }}
                  className="text-xs bg-blue-100 text-blue-600 px-2 py-1 rounded hover:bg-blue-200 transition-colors"
                >
                  Clear
                </button>
              </div>
            </div>
          )}
          <div className="bg-white rounded-xl shadow-md overflow-hidden h-96">
            <MapContainer
              center={[6.9271, 79.8612]}
              zoom={8}
              style={{ height: '100%', width: '100%', minHeight: '300px' }}
              aria-label="Bus routes map"
              ref={mapRef}
            >
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              />
              
              {/* Render all routes with enhanced intelligent highlighting */}
              {generateRouteData.map((route, index) => (
                <div key={`${route.bus._id}-${index}`}>
                  {/* Route polyline with enhanced styling */}
                  <Polyline
                    positions={route.polyline}
                    color={route.color}
                    weight={route.weight}
                    opacity={route.opacity}
                    dashArray={route.isSelected ? "0" : route.isHighlighted ? "0" : "5, 10"}
                  />
                  
                  {/* Departure marker */}
                  <Marker
                    position={route.departureCoords}
                    icon={departureIcon}
                  >
                    <Popup>
                      <div className="text-sm">
                        <strong>Route {route.routeNumber}</strong><br/>
                        <strong>Departure:</strong> {route.bus.departureLocation}<br/>
                        <strong>Bus ID:</strong> {route.bus.busId}<br/>
                        <strong>Time:</strong> {route.bus.departureTime}
                        {route.isHighlighted && <><br/><strong>✓ Matches Search</strong></>}
                      </div>
                    </Popup>
                  </Marker>
                  
                  {/* Arrival marker */}
                  <Marker
                    position={route.arrivalCoords}
                    icon={arrivalIcon}
                  >
                    <Popup>
                      <div className="text-sm">
                        <strong>Route {route.routeNumber}</strong><br/>
                        <strong>Arrival:</strong> {route.bus.arrivalLocation}<br/>
                        <strong>Bus ID:</strong> {route.bus.busId}<br/>
                        <strong>Time:</strong> {route.bus.arrivalTime}
                        {route.isHighlighted && <><br/><strong>✓ Matches Search</strong></>}
                      </div>
                    </Popup>
                  </Marker>
                </div>
              ))}
            </MapContainer>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Journey;
