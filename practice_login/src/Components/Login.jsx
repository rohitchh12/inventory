import { useState, useEffect } from "react";

export default function Login({onLoginSuccess}){

     const [user,setUser] = useState(null)
  const [username,setUsername] = useState('');
  const [password,setPassword] = useState('');

async function handleSubmit(e){
  e.preventDefault();
  try {
      const response = await fetch('http://localhost:5003/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.message || 'Login failed');
      }

      if (onLoginSuccess) {
        onLoginSuccess(data.user);}
      console.log('Server response:', data);
    } catch (err) {
      console.error('Failed to submit:', err);
    }
  }

    return(
        <div>
        <form onSubmit={handleSubmit}>
      <h1>Username</h1>
      <input type="text" value={username} onChange={(e)=>(setUsername(e.target.value))}/>
      <br/>
      <h1>Password</h1>
      <input type="text" value={password} onChange={(e)=>(setPassword(e.target.value))}/>
      <button type="submit">Submit</button>
        </form>
        </div>
    )
}