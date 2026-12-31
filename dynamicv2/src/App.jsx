import { useContext, useEffect, useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import './App.css'
import Login from './Components/Login'
import { AuthContext, AuthProvider } from './AuthContext';

function App() {

function ProtectedRoute({children}){
 const {token} = useContext(AuthContext);

 if(!token){
  return <Navigate to='/login' replace/>
 }
return children;
}

 function Home(){
 const [data, setData] = useState(null)
  const {token, user, logout} = useContext(AuthContext);

  useEffect(()=>{

    if(!user)return;
    async function test(){


      const res2 = await fetch('http://localhost:5007/test',{
        headers : {'Authorization' : `Bearer ${token}`}
      });
      const res3 = await res2.json(); 
      setData(res3);
    }
    test();
  },[token]) 

  return(<>
  <h1>Welcome, {user}</h1>
  <h2>{data?.message}</h2>
  <button onClick={logout}>Logout</button>
  </>)
 }

  return (
    <>   
    <AuthProvider>
      <BrowserRouter>
      <Routes>
        <Route path = '/login' element = {<Login/>}/>
        <Route path='/' element = {
          <ProtectedRoute>
          <Home/>
        </ProtectedRoute>
        } />
        <Route path = "*" element = {<Navigate to='/login' replace/>}/> 
      </Routes>
      
      </BrowserRouter>
    </AuthProvider>
    
    
    </>
  )
}

export default App
