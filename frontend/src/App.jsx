import React, { Suspense, useEffect, useState } from 'react'
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom'
import { motion, AnimatePresence } from 'framer-motion'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import ScrollToTop from './components/ScrollToTop'
import ErrorBoundary from './components/ErrorBoundary'
import ProtectedRoute from './components/ProtectedRoute'
import LoginModal from './components/LoginModal'
import { clearAdminSession } from './services/dataFixApi'

// Lazy load pages for performance
const Home = React.lazy(() => import('./pages/Home'))
const Journey = React.lazy(() => import('./pages/Journey'))
const About = React.lazy(() => import('./pages/About'))
const FAQ = React.lazy(() => import('./pages/FAQ'))
const Contact = React.lazy(() => import('./pages/Contact'))
const Dashboard = React.lazy(() => import('./pages/Dashboard'))
const NewDashboard = React.lazy(() => import('./pages/NewDashboard'))
const CRUDDashboard = React.lazy(() => import('./pages/CRUDDashboard'))
const RouteCRUDPage = React.lazy(() => import('./pages/RouteCRUDPage'))
const DataFixPage = React.lazy(() => import('./pages/DataFixPage'))
const BookingPage = React.lazy(() => import('./pages/BookingPage'))

// Loading fallback component
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
  </div>
)

// Animated wrapper for pages
const AnimatedPage = ({ children }) => (
  <motion.div
    initial={{ opacity: 0, y: 20 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -20 }}
    transition={{ duration: 0.4, ease: 'easeInOut' }}
  >
    {children}
  </motion.div>
)

// Main App component with animated routes
function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const [isLoggedIn, setIsLoggedIn] = useState(false)
  const [showLoginModal, setShowLoginModal] = useState(false)

  // Check auth status on mount
  useEffect(() => {
    try {
      const authStatus = localStorage.getItem('auth')
      if (authStatus === 'true') {
        setIsLoggedIn(true)
      }
    } catch (error) {
      console.error('Auth check error:', error)
      setIsLoggedIn(false)
    }
  }, [])

  // Logout handler
  const handleLogout = () => {
    try {
      clearAdminSession()
      setIsLoggedIn(false)
      navigate('/')
    } catch (error) {
      console.error('Logout error:', error)
      navigate('/')
    }
  }

  // Login handler
  const handleLogin = () => {
    setIsLoggedIn(true)
    setShowLoginModal(false)
    localStorage.setItem('auth', 'true')
    navigate('/dashboard')
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-gray-50">
        <ScrollToTop />
        <Navbar 
          isLoggedIn={isLoggedIn} 
          onLoginClick={() => setShowLoginModal(true)}
          onLogout={handleLogout}
        />
        
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            {/* Public Routes */}
            <Route path="/" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <Home />
                </AnimatedPage>
              </Suspense>
            } />
            
            <Route path="/journey" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <Journey />
                </AnimatedPage>
              </Suspense>
            } />

            <Route path="/booking/:routeId" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <BookingPage />
                </AnimatedPage>
              </Suspense>
            } />
            
            <Route path="/about" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <About />
                </AnimatedPage>
              </Suspense>
            } />
            
            <Route path="/faq" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <FAQ />
                </AnimatedPage>
              </Suspense>
            } />
            
            <Route path="/contact" element={
              <Suspense fallback={<PageLoader />}>
                <AnimatedPage>
                  <Contact />
                </AnimatedPage>
              </Suspense>
            } />

            {/* Protected Dashboard Route */}
            <Route path="/dashboard" element={
              <Suspense fallback={<PageLoader />}>
                <ProtectedRoute isLoggedIn={isLoggedIn}>
                  <AnimatedPage>
                    <CRUDDashboard onLogout={handleLogout} />
                  </AnimatedPage>
                </ProtectedRoute>
              </Suspense>
            } />
            
            {/* Route CRUD Page */}
            <Route path="/routes" element={
              <Suspense fallback={<PageLoader />}>
                <ProtectedRoute isLoggedIn={isLoggedIn}>
                  <AnimatedPage>
                    <RouteCRUDPage onLogout={handleLogout} />
                  </AnimatedPage>
                </ProtectedRoute>
              </Suspense>
            } />
            
            {/* New Dashboard Route */}
            <Route path="/dashboard-new" element={
              <Suspense fallback={<PageLoader />}>
                <ProtectedRoute isLoggedIn={isLoggedIn}>
                  <AnimatedPage>
                    <NewDashboard onLogout={handleLogout} />
                  </AnimatedPage>
                </ProtectedRoute>
              </Suspense>
            } />
            
            {/* Protected Data Fix Route */}
            <Route path="/data-fix" element={
              <Suspense fallback={<PageLoader />}>
                <ProtectedRoute isLoggedIn={isLoggedIn}>
                  <AnimatedPage>
                    <DataFixPage onLogout={handleLogout} />
                  </AnimatedPage>
                </ProtectedRoute>
              </Suspense>
            } />

            {/* Original Dashboard Route (for fallback) */}
            <Route path="/dashboard-old" element={
              <Suspense fallback={<PageLoader />}>
                <ProtectedRoute isLoggedIn={isLoggedIn}>
                  <AnimatedPage>
                    <Dashboard onLogout={handleLogout} />
                  </AnimatedPage>
                </ProtectedRoute>
              </Suspense>
            } />
          </Routes>
        </AnimatePresence>

        <Footer />
        
        {/* Administrator Login Modal */}
        <LoginModal
          isOpen={showLoginModal}
          onClose={() => setShowLoginModal(false)}
          onLogin={handleLogin}
        />
      </div>
    </ErrorBoundary>
  )
}

export default App
