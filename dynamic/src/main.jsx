import { StrictMode, useState, createContext } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import './index.css';
import App from './App.jsx';
import Entry from './Components/entry.jsx';

// 1. Create a shared box for user state
export const UserContext = createContext(null);

// 2. Top-level routes (no children = no <Outlet /> needed)
const router = createBrowserRouter([
  {
    path: '/',
    element: <App />,
  },
  {
    path: '/entry',
    element: <Entry />,
  },
]);

function Root() {
  const [user, setUser] = useState(null);

  return (
    <UserContext.Provider value={{ user, setUser }}>
      <RouterProvider router={router} />
    </UserContext.Provider>
  );
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Root />
  </StrictMode>
);