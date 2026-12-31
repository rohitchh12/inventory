import { useState, useEffect } from "react";
import Login from "./Components/Login.jsx";

function App(){
  const [currentUser, setCurrentUser] = useState(null);

  function handleLoginSuccess(user) {
    setCurrentUser(user);
  }

  function handleLogout() {
    setCurrentUser(null);
  }
const canseehome = currentUser?.role ==='home_only';
const canseematerials = currentUser?.role === 'admin';

return(
  <div>
    <div>
{!currentUser ? (
        <Login onLoginSuccess={handleLoginSuccess} />
      ) : (
        <div>
          <h2>Welcome, {currentUser.name}!</h2>
          <p>Username: {currentUser.username}</p>
          <p>Role: {currentUser.role}</p>
          <button onClick={handleLogout}>Log out</button>
        </div>
      )}  </div>
      <div>
       {canseehome && (
        <h1>home </h1>
       )} 
        {canseematerials && (<h1>materials</h1>)}
      </div> 
  </div>
)

}

export default App