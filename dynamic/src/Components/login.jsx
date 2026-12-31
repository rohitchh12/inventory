    import { useState,useEffect } from "react";

    export default function login({setUser}){

        const [username, setUsername] = useState('');
            const [password, setPassword] = useState('');


    async function handleSubmit(e){
    e.preventDefault();
        const res = await fetch('http://localhost:5006/login',{
            method : 'POST',
            headers : {'Content-Type' : 'application/json'},
            body : JSON.stringify({username, password})
        })
        const data = await res.json();
        console.log(`frontend data -  ${data.message}`);
        if(data.success){
            localStorage.setItem('token', data.token);
            setUser(data.user)};
        
    }

    return(
        <>
        <form onSubmit={handleSubmit}>
        <h1>Enter Username</h1>
        <input type="text" value={username} onChange={(e)=>{setUsername(e.target.value)}}/>
        <h1>Password</h1>
        <input type="text" value={password} onChange={(e)=>{setPassword(e.target.value)}}/>
        <button type="submit">Submit</button>
        </form>
        </>
    )

    }