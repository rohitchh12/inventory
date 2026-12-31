import { useEffect, useState, useContext } from 'react'
import './App.css'
import Login from './Components/login'
import entry from './Components/entry'
import {NavLink} from 'react-router-dom'
import { UserContext } from './main.jsx';
function App() {
  const [testres, setTestRes] = useState('')
const { user, setUser } = useContext(UserContext);
  useEffect(()=>{
   async function test(){
      const res = await fetch('http://localhost:5006/');
      const res2 = await res.json();
      setTestRes(res2);
      console.log(testres);
    }
    test();

  },[])

  return (
   <>
  {!user ? (
    <Login setUser={setUser} />
  ) : (
    <>
      <NavLink to="/entry">Entry Page</NavLink>
      <p>{testres?.message}</p>
    </>
  )}
</>
  )
}

export default App
