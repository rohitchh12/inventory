import { useState, useEffect } from "react";
import Materials from "./Components/Materials.jsx";
import Login from "./Components/Login.jsx";

function App() {
  const [user, setUser] = useState(null);

  // Restore user session if the page reloads
  useEffect(() => {
    const savedUser = localStorage.getItem("currentUser");
    if (savedUser) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  function handleLoginSuccess(userData) {
    setUser(userData);
    localStorage.setItem("currentUser", JSON.stringify(userData));
  }

  function handleLogout() {
    setUser(null);
    localStorage.removeItem("currentUser");
  }

  // 1. Show login screen if not authenticated
  if (!user) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  // 2. Role access rules
  const canSeeHome = user.role === "home_only" || user.role === "admin";
  const canSeeMaterials = user.role === "materials_only" || user.role === "admin";

  return (
    <div style={{ margin: "20px" }}>
      <header>
        <span>Logged in as: <strong>{user.name}</strong> ({user.role})</span>
        <button onClick={handleLogout} style={{ marginLeft: "15px" }}>
          Logout
        </button>
      </header>
      
      <hr />

      {/* Render "App Home" only for permitted roles */}
      {canSeeHome && (
        <section>
          <h1>App Home</h1>
        </section>
      )}

      {/* Render Materials component only for permitted roles */}
      {canSeeMaterials && (
        <section>
          <h2>Materials List</h2>
          <Materials />
        </section>
      )}
    </div>
  );
}

export default App;