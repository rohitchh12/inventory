import { useState } from 'react';
import './App.css';
import Login from './Components/login.jsx';

function App() {
  const [user, setUser] = useState(null);
  const [protectedData, setProtectedData] = useState('');
  const [apiError, setApiError] = useState('');

  function handleLogin(userData) {
    setUser(userData);
  }

  function handleLogout() {
    localStorage.removeItem('token');
    setUser(null);
    setProtectedData('');
    setApiError('');
  }

  // Fetch role-specific data using the JWT
  async function fetchRoleData(endpoint) {
    setApiError('');
    setProtectedData('');
    const token = localStorage.getItem('token');

    try {
      const res = await fetch(`http://localhost:5005/${endpoint}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      const data = await res.json();

      if (res.ok) {
        setProtectedData(data.data);
      } else {
        setApiError(data.message); // Displays 403 Forbidden if wrong role
      }
    } catch (err) {
      setApiError('Request failed');
    }
  }

  return (
    <div style={{ padding: '20px' }}>
      {!user ? (
        <Login onLoginSuccess={handleLogin} />
      ) : (
        <div>
          <h2>Welcome, {user.username}!</h2>
          <p>Your Role: <strong>{user.role}</strong></p>
          <button onClick={handleLogout}>Logout</button>

          <hr style={{ margin: '20px 0' }} />

          <h3>Test Role-Based Routes</h3>
          <button onClick={() => fetchRoleData('veneer-data')}>
            Fetch Veneer Data (Needs 'veneer')
          </button>
          <button onClick={() => fetchRoleData('wood-data')} style={{ marginLeft: '10px' }}>
            Fetch Wood Data (Needs 'wood' / 'admin')
          </button>

          {protectedData && (
            <p style={{ color: 'green', marginTop: '15px' }}>
              <strong>Server Response:</strong> {protectedData}
            </p>
          )}
          {apiError && (
            <p style={{ color: 'red', marginTop: '15px' }}>
              <strong>Access Denied:</strong> {apiError}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export default App;