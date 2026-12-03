import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaBars, FaTimes, FaMoon, FaSun, FaSignOutAlt } from 'react-icons/fa';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';

const Navbar = ({ isLoggedIn, onLoginClick, onLogout }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Handle scroll effect
  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const navItems = [
    { name: 'Home', path: '/' },
    { name: 'Journey', path: '/journey' },
    { name: 'About Us', path: '/about' },
    { name: 'FAQs', path: '/faq' },
    { name: 'Contact', path: '/contact' },
    ...(isLoggedIn
      ? [
          { name: 'Dashboard', path: '/dashboard' },
          { name: 'Data Fix', path: '/data-fix' },
        ]
      : []),
  ];

  const handleNavClick = (path) => {
    if (path.startsWith('#')) {
      // Handle smooth scroll to section
      const element = document.querySelector(path);
      if (element) {
        element.scrollIntoView({ behavior: 'smooth' });
      }
    } else {
      navigate(path);
    }
  };

  return (
    <nav
      className={`sticky top-0 left-0 right-0 z-[1000] transition-all duration-300 ${
        scrolled
          ? 'bg-white/90 backdrop-blur-lg border-b border-gray-200/50 shadow-lg'
          : 'bg-white/80 backdrop-blur-lg border-b border-gray-200/30'
      } ${isDarkMode ? 'dark:bg-black/70' : ''}`}
    >
      <div className="px-10 py-4">
        <div className="flex justify-between items-center">
          {/* Logo */}
          <Link to="/" className="flex items-center space-x-3 group">
            <div className="w-10 h-10 bg-blue-600 rounded-lg flex items-center justify-center transform transition-all duration-300 group-hover:scale-110 group-hover:rotate-3 shadow-md">
              <span className="text-white font-bold text-xl">M</span>
            </div>
            <span className="text-xl font-semibold text-gray-900 group-hover:text-blue-600 transition-all duration-300 tracking-wide">
              Magiya
            </span>
          </Link>

          {/* Desktop Navigation */}
          <div className="hidden md:flex items-center gap-8">
            {navItems.map((item) => (
              <NavLink
                key={item.name}
                to={item.path}
                className={({ isActive }) => 
                  `relative text-gray-700 hover:text-blue-600 transition-all duration-300 font-medium group ${
                    isActive ? 'text-blue-600 font-bold' : ''
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className={`transition-transform duration-300 ${isActive ? 'scale-105' : ''}`}>
                      {item.name}
                    </span>
                    <span
                      className={`absolute bottom-0 left-1/2 transform -translate-x-1/2 h-0.5 bg-blue-600 transition-all duration-300 ${
                        isActive 
                          ? 'w-full' 
                          : 'w-0 group-hover:w-full'
                      }`}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          {/* Right Side */}
          <div className="flex items-center gap-4">
            {/* Dark Mode Toggle */}
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 rounded-full hover:bg-gray-200 transition-all duration-300"
            >
              <AnimatePresence mode="wait">
                {isDarkMode ? (
                  <FaSun className="w-5 h-5 text-yellow-500" key="sun" />
                ) : (
                  <FaMoon className="w-5 h-5 text-gray-600" key="moon" />
                )}
              </AnimatePresence>
            </button>

            {/* Login/Logout Button - Desktop */}
            {isLoggedIn ? (
              <button 
                onClick={onLogout}
                className="hidden md:block bg-red-600 text-white px-6 py-2 rounded-xl shadow-md hover:scale-105 hover:shadow-lg transition-all duration-300 flex items-center gap-2"
              >
                <FaSignOutAlt className="text-sm" />
                Logout
              </button>
            ) : (
              <button 
                onClick={onLoginClick}
                className="hidden md:block bg-blue-600 text-white px-6 py-2 rounded-xl shadow-md hover:scale-105 hover:shadow-lg transition-all duration-300"
              >
                Login
              </button>
            )}

            {/* Mobile Menu Button */}
            <button
              onClick={() => setIsOpen(!isOpen)}
              className="md:hidden text-gray-700 hover:text-blue-600 transition-all duration-300"
            >
              <AnimatePresence mode="wait">
                {isOpen ? (
                  <FaTimes className="w-6 h-6" key="close" />
                ) : (
                  <FaBars className="w-6 h-6" key="menu" />
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        <AnimatePresence>
          {isOpen && (
            <motion.div
              initial={{ opacity: 0, height: 0, y: -20 }}
              animate={{ opacity: 1, height: 'auto', y: 0 }}
              exit={{ opacity: 0, height: 0, y: -20 }}
              transition={{ duration: 0.3, ease: 'easeInOut' }}
              className="md:hidden bg-white shadow-xl rounded-b-2xl overflow-hidden mt-4"
            >
              <div className="py-4 space-y-1">
                {navItems.map((item, index) => (
                  <motion.div
                    key={item.name}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.2, delay: index * 0.1 }}
                  >
                    <NavLink
                      to={item.path}
                      className={({ isActive }) => 
                        `block px-6 py-3 text-gray-700 hover:text-blue-600 hover:bg-gray-100 transition-all duration-300 font-medium text-lg ${
                          isActive ? 'text-blue-600 bg-blue-50 font-bold' : ''
                        }`
                      }
                      onClick={() => setIsOpen(false)}
                    >
                      {item.name}
                    </NavLink>
                  </motion.div>
                ))}
                <motion.div
                  initial={{ opacity: 0, x: -20 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.2, delay: navItems.length * 0.1 }}
                  className="px-6 py-3"
                >
                  {isLoggedIn ? (
                    <button 
                      onClick={onLogout}
                      className="w-full bg-red-600 text-white px-6 py-3 rounded-xl shadow-md hover:scale-105 hover:shadow-lg transition-all duration-300 flex items-center justify-center gap-2"
                    >
                      <FaSignOutAlt className="text-sm" />
                      Logout
                    </button>
                  ) : (
                    <button 
                      onClick={onLoginClick}
                      className="w-full bg-blue-600 text-white px-6 py-3 rounded-xl shadow-md hover:scale-105 hover:shadow-lg transition-all duration-300"
                    >
                      Login
                    </button>
                  )}
                </motion.div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </nav>
  );
};

export default Navbar;
