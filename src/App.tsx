import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
// import Navbar from './components/Navbar'; // Keeping for Customer Layout usage if needed independently or inside CustomerLayout
import Home from './pages/Home';
import Menu from './pages/Menu';
import About from './pages/About';
import Cart from './pages/Cart';
import Admin from './pages/Admin'; // Existing Admin page, maybe mapped to /admin/dashboard
import UserManagement from './pages/UserManagement';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { UserProvider } from './context/UserContext';
import { SaleProvider } from './context/SaleContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import PaymentSuccess from './pages/PaymentSuccess';
import Register from './pages/Register';
import POS from './pages/POS';
import Accounting from './pages/Accounting';
import Warehouse from './pages/Warehouse';
import Procurement from './pages/Procurement';
import StoreManagement from './pages/StoreManagement';
import ManagerDashboard from './pages/ManagerDashboard';
import ScheduleCalendar from './pages/ScheduleCalendar';
import EmployeeHours from './pages/EmployeeHours';
import PayrollCalculator from './pages/PayrollCalculator';
import SmartPredictions from './pages/SmartPredictions';
import KitchenOrders from './pages/KitchenOrders';
import OrderBoard from './pages/OrderBoard';
import CustomerLayout from './layouts/CustomerLayout';
import EmployeeLayout from './layouts/EmployeeLayout';
import ManagerLayout from './layouts/ManagerLayout';
import AdminLayout from './layouts/AdminLayout';
import ProtectedRoute from './components/ProtectedRoute';
import DevTools from './components/DevTools';

const App: React.FC = () => {
  return (
    <AuthProvider>
      <UserProvider>
        <SaleProvider>
          <CartProvider>
            <DevTools />
            <Router>
              <Routes>
                {/* Public / Customer Routes */}
                <Route element={<CustomerLayout />}>
                  <Route path="/" element={<Home />} />
                  <Route path="/menu" element={<Menu />} />
                  <Route path="/about" element={<About />} />
                  <Route path="/cart" element={<Cart />} />
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<Signup />} />
                  <Route path="/register" element={<Register />} />
                  <Route path="/payment-success" element={<PaymentSuccess />} />
                </Route>

                {/* Employee Routes */}
                <Route path="/employee" element={<ProtectedRoute allowedRoles={['employee', 'manager', 'admin']} />}>
                  <Route element={<EmployeeLayout />}>
                    <Route index element={<Navigate to="pos" replace />} />
                    <Route path="pos" element={<POS />} />
                    <Route path="orders" element={<KitchenOrders />} />
                    <Route path="buyer" element={<Procurement />} />
                    <Route path="hours" element={<EmployeeHours />} />
                  </Route>
                </Route>

                {/* Manager Routes */}
                <Route path="/manager" element={<ProtectedRoute allowedRoles={['manager', 'admin']} />}>
                  <Route element={<ManagerLayout />}>
                    <Route index element={<Navigate to="dashboard" replace />} />
                    <Route path="dashboard" element={<ManagerDashboard />} />
                    <Route path="store" element={<StoreManagement />} />
                    <Route path="accounting" element={<Accounting />} />
                    <Route path="warehouse" element={<Warehouse />} />
                    <Route path="pos" element={<POS />} />
                    <Route path="schedule" element={<ScheduleCalendar />} />
                    <Route path="buyer" element={<Procurement />} />
                    <Route path="payroll" element={<PayrollCalculator />} />
                    <Route path="orders" element={<KitchenOrders />} />
                    <Route path="predictions" element={<SmartPredictions />} />
                  </Route>
                </Route>

                {/* Admin Routes */}
                <Route path="/admin" element={<ProtectedRoute allowedRoles={['admin']} />}>
                  <Route element={<AdminLayout />}>
                    <Route index element={<Navigate to="stores" replace />} />
                    <Route path="stores" element={<Admin />} /> {/* Mapping old Admin page here for now */}
                    <Route path="users" element={<UserManagement />} />
                    <Route path="predictions" element={<SmartPredictions />} />
                    <Route path="settings" element={<div>Settings</div>} /> {/* Placeholder */}
                  </Route>
                </Route>

                {/* Public Order Board (no auth, no layout) */}
                <Route path="/board" element={<OrderBoard />} />

                {/* Catch all - redirect to home */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Router>
          </CartProvider>
        </SaleProvider>
      </UserProvider>
    </AuthProvider>
  );
}

export default App;
