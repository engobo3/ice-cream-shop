import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { UserProvider } from './context/UserContext';
import { SaleProvider } from './context/SaleContext';
import { ToastProvider } from './context/ToastContext';
import ErrorBoundary from './components/ErrorBoundary';
import Toaster from './components/Toaster';
import AsyncErrorListener from './components/AsyncErrorListener';
import CustomerLayout from './layouts/CustomerLayout';
import EmployeeLayout from './layouts/EmployeeLayout';
import ManagerLayout from './layouts/ManagerLayout';
import AdminLayout from './layouts/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import DevTools from './components/DevTools';
import IdleLogoutSentinel from './components/IdleLogoutSentinel';

// ─── Lazy page bundles (one chunk per role group) ────────────────────────────
// Customer / public
const Home           = lazy(() => import('./pages/Home'));
const Menu           = lazy(() => import('./pages/Menu'));
const About          = lazy(() => import('./pages/About'));
const Cart           = lazy(() => import('./pages/Cart'));
const Login          = lazy(() => import('./pages/Login'));
const Signup         = lazy(() => import('./pages/Signup'));
const Register       = lazy(() => import('./pages/Register'));
const PaymentSuccess = lazy(() => import('./pages/PaymentSuccess'));
const MyOrders       = lazy(() => import('./pages/MyOrders'));
const OrderDetails   = lazy(() => import('./pages/OrderDetails'));

// Shared employee / manager
const POS            = lazy(() => import('./pages/POS'));
const KitchenOrders  = lazy(() => import('./pages/KitchenOrders'));
const Procurement    = lazy(() => import('./pages/Procurement'));
const EmployeeHours  = lazy(() => import('./pages/EmployeeHours'));

// Manager-only
const ManagerDashboard = lazy(() => import('./pages/ManagerDashboard'));
const Accounting       = lazy(() => import('./pages/Accounting'));
const Warehouse        = lazy(() => import('./pages/Warehouse'));
const StoreManagement  = lazy(() => import('./pages/StoreManagement'));
const ScheduleCalendar = lazy(() => import('./pages/ScheduleCalendar'));
const PayrollCalculator = lazy(() => import('./pages/PayrollCalculator'));
const SmartPredictions  = lazy(() => import('./pages/SmartPredictions'));

// Admin-only
const Admin          = lazy(() => import('./pages/Admin'));
const UserManagement = lazy(() => import('./pages/UserManagement'));

// Public standalone (no layout)
const OrderBoard     = lazy(() => import('./pages/OrderBoard'));

// Simple spinner shown while a lazy chunk loads
const PageSpinner = () => (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <div style={{ fontSize: '2rem' }}>⏳</div>
    </div>
);

const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <AsyncErrorListener />
        <AuthProvider>
          <UserProvider>
            <SaleProvider>
              <CartProvider>
                <DevTools />
                <Toaster />
                <Router>
                  <IdleLogoutSentinel />
                  <Routes>
                    {/* Public / Customer Routes */}
                    <Route element={<CustomerLayout />}>
                      <Route path="/" element={<Suspense fallback={<PageSpinner />}><Home /></Suspense>} />
                      <Route path="/menu" element={<Suspense fallback={<PageSpinner />}><Menu /></Suspense>} />
                      <Route path="/about" element={<Suspense fallback={<PageSpinner />}><About /></Suspense>} />
                      <Route path="/cart" element={<Suspense fallback={<PageSpinner />}><Cart /></Suspense>} />
                      <Route path="/login" element={<Suspense fallback={<PageSpinner />}><Login /></Suspense>} />
                      <Route path="/signup" element={<Suspense fallback={<PageSpinner />}><Signup /></Suspense>} />
                      <Route path="/register" element={<Suspense fallback={<PageSpinner />}><Register /></Suspense>} />
                      <Route path="/payment-success" element={<Suspense fallback={<PageSpinner />}><PaymentSuccess /></Suspense>} />
                      <Route path="/orders" element={<Suspense fallback={<PageSpinner />}><MyOrders /></Suspense>} />
                      <Route path="/orders/:id" element={<Suspense fallback={<PageSpinner />}><OrderDetails /></Suspense>} />
                    </Route>

                    {/* Employee Routes */}
                    <Route path="/employee" element={<ProtectedRoute allowedRoles={['employee', 'manager', 'admin']} />}>
                      <Route element={<EmployeeLayout />}>
                        <Route index element={<Navigate to="pos" replace />} />
                        <Route path="pos" element={<Suspense fallback={<PageSpinner />}><POS /></Suspense>} />
                        <Route path="orders" element={<Suspense fallback={<PageSpinner />}><KitchenOrders /></Suspense>} />
                        <Route path="buyer" element={<Suspense fallback={<PageSpinner />}><Procurement /></Suspense>} />
                        <Route path="hours" element={<Suspense fallback={<PageSpinner />}><EmployeeHours /></Suspense>} />
                      </Route>
                    </Route>

                    {/* Manager Routes */}
                    <Route path="/manager" element={<ProtectedRoute allowedRoles={['manager', 'admin']} />}>
                      <Route element={<ManagerLayout />}>
                        <Route index element={<Navigate to="dashboard" replace />} />
                        <Route path="dashboard" element={<Suspense fallback={<PageSpinner />}><ManagerDashboard /></Suspense>} />
                        <Route path="store" element={<Suspense fallback={<PageSpinner />}><StoreManagement /></Suspense>} />
                        <Route path="accounting" element={<Suspense fallback={<PageSpinner />}><Accounting /></Suspense>} />
                        <Route path="warehouse" element={<Suspense fallback={<PageSpinner />}><Warehouse /></Suspense>} />
                        <Route path="pos" element={<Suspense fallback={<PageSpinner />}><POS /></Suspense>} />
                        <Route path="schedule" element={<Suspense fallback={<PageSpinner />}><ScheduleCalendar /></Suspense>} />
                        <Route path="buyer" element={<Suspense fallback={<PageSpinner />}><Procurement /></Suspense>} />
                        <Route path="payroll" element={<Suspense fallback={<PageSpinner />}><PayrollCalculator /></Suspense>} />
                        <Route path="orders" element={<Suspense fallback={<PageSpinner />}><KitchenOrders /></Suspense>} />
                        <Route path="predictions" element={<Suspense fallback={<PageSpinner />}><SmartPredictions /></Suspense>} />
                      </Route>
                    </Route>

                    {/* Admin Routes */}
                    <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']} />}>
                      <Route element={<AdminLayout />}>
                        <Route index element={<Navigate to="stores" replace />} />
                        <Route path="stores" element={<Suspense fallback={<PageSpinner />}><Admin /></Suspense>} />
                        <Route path="users" element={<Suspense fallback={<PageSpinner />}><UserManagement /></Suspense>} />
                        <Route path="predictions" element={<Suspense fallback={<PageSpinner />}><SmartPredictions /></Suspense>} />
                        <Route path="settings" element={<div>Settings</div>} /> {/* Placeholder */}
                      </Route>
                    </Route>

                    {/* Public Order Board (no auth, no layout) */}
                    <Route path="/board" element={<Suspense fallback={<PageSpinner />}><OrderBoard /></Suspense>} />

                    {/* Catch all - redirect to home */}
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </Router>
              </CartProvider>
            </SaleProvider>
          </UserProvider>
        </AuthProvider>
      </ToastProvider>
    </ErrorBoundary>
  );
}

export default App;
