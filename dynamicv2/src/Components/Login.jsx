import { useState, useEffect, useContext, use } from "react";
import { AuthContext } from "../AuthContext";
import {useNavigate} from 'react-router-dom';

export default function Login(){
const [username, setUsername] = useState('');
const [password, setPassword] = useState('');
const {login} = useContext(AuthContext);
const navigate = useNavigate();

async function handlesubmit(e){
    e.preventDefault();
    const res = await fetch('http://localhost:5007/login',{
        method : 'Post',
        headers : {'Content-Type' : 'application/json'},
        body : JSON.stringify({username, password}),
    })

    const res2 = await res.json();
    console.log(`frontend response - ${res2.message}`)

    if(res2.success){
        login(res2.token , res2.user);
        navigate('/');
    }
    
}

return(
<>
<form onSubmit={handlesubmit}>
        <h1>Enter Username</h1>
        <input type="text" value={username} onChange={(e)=>{setUsername(e.target.value)}}/>
        <h1>Enter Password</h1>
        <input type="text" value={password} onChange={(e)=>{setPassword(e.target.value)}}/>
        <button type="submit">Submit</button>
    </form>
</>

)}