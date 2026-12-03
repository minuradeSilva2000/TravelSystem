import React from 'react';
import { LogOut } from 'lucide-react';

const LogoutButton = ({ 
  onLogout, 
  variant = 'primary', // 'primary' | 'secondary'
  children = 'Logout',
  className = '',
  disabled = false 
}) => {
  const baseClasses = "flex items-center gap-2 px-4 py-2 rounded-lg transition-all duration-300 font-medium";
  
  const variantClasses = {
    primary: "bg-red-600 text-white hover:bg-red-700 hover:scale-105 shadow-md hover:shadow-lg",
    secondary: "bg-orange-600 text-white hover:bg-orange-700 hover:scale-105 shadow-md hover:shadow-lg"
  };

  const buttonClasses = `${baseClasses} ${variantClasses[variant]} ${className} ${disabled ? 'opacity-50 cursor-not-allowed' : ''}`;

  return (
    <button
      onClick={onLogout}
      disabled={disabled}
      className={buttonClasses}
    >
      <LogOut className="w-4 h-4" />
      {children}
    </button>
  );
};

export default LogoutButton;
