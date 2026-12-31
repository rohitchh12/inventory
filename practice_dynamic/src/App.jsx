import { useState } from 'react'
import Rohit from './Components/users/Rohit.jsx'
import './App.css'
import Login from './Components/Login.jsx'

function App() {
  const [user, setUser] = useState(null)

function handleLoginSuccess(user){
  setUser(user);
}

function handlelogout(){
  setUser('');
}

  return (
    <>
    {!user?(<Login onloginsucess={handleLoginSuccess}/>) :
    (<div><h1>welcome {user?.username}</h1>
    {user?.username === 'rohit123' && <Rohit/>}
    
      <button onClick={handlelogout}>Logout</button></div>

    )}


    </>
  )
}

export default App
