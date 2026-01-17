import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import Navbar from './components/Navbar';
import Home from './pages/Home';
import Menu from './pages/Menu';
import About from './pages/About';
import Cart from './pages/Cart';
import Admin from './pages/Admin';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import { UserProvider } from './context/UserContext';
import { SaleProvider } from './context/SaleContext';
import Login from './pages/Login';
import Signup from './pages/Signup';
import PaymentSuccess from './pages/PaymentSuccess';

function App() {
  return (
    <AuthProvider>
      <UserProvider>
        <SaleProvider>
          <CartProvider>
            <Router>
              <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
                <Navbar />
                <main style={{ flex: 1 }}>
                  <Routes>
                    <Route path="/" element={<Home />} />
                    <Route path="/menu" element={<Menu />} />
                    <Route path="/about" element={<About />} />
                    <Route path="/cart" element={<Cart />} />
                    <Route path="/admin" element={<Admin />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/signup" element={<Signup />} />
                    <Route path="/payment-success" element={<PaymentSuccess />} />
                  </Routes>
                </main>
                <footer style={{
                  backgroundColor: 'var(--color-dark)',
                  color: 'var(--color-white)',
                  padding: '3rem 0',
                  marginTop: 'auto',
                  textAlign: 'center'
                }}>
                  <div className="container">
                    <p>&copy; 2024 SCOOPS Ice Cream. All rights reserved.</p>
                  </div>
                </footer>
              </div>
            </Router>
          </CartProvider>
        </SaleProvider>
      </UserProvider>
    </AuthProvider>
  );
}

export default App;
