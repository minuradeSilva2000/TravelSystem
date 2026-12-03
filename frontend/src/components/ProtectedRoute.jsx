import React, { useEffect } from 'react';
import { useNavigate, Navigate } from 'react-router-dom';
import { motion } from 'framer-motion';

const ProtectedRoute = ({ children }) => {
  const navigate = useNavigate();

  // Check auth status
  const isAuth = localStorage.getItem('auth');
  
  if (!isAuth) {
    return <Navigate to="/" replace />;
  }

  // If logged in, render children
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
    >
      {children}
    </motion.div>
  );
};

export default ProtectedRoute;
