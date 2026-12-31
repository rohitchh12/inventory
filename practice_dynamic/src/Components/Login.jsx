import { useState, useEffect } from "react";

export default function Login({onloginsucess}){
const [username,setUsername] = useState('');
const [password,setPassword] = useState('');
const [user, setUser] = useState('');

async function handleSubmit(e) {
    e.preventDefault(); 
    const result = await fetch("http://localhost:5004/login", {
        method : 'POST',
        headers : {'Content-Type': 'application/json'},
        body : JSON.stringify({username,password})
    });
    const response = await result.json();
    console.log(response);
    console.log(response.user);
    if(response.success){
        setUser(response.user.username)
    }
    console.log(` logged in as ${user}`);
    if(onloginsucess){
        onloginsucess(response.user);
    }
}

return(
    <div>
        <form onSubmit={handleSubmit}>
            <h1>Username</h1>
            <input value={username} type="text" onChange={(e)=>setUsername(e.target.value)}/>
            <br/>
            <h1>Password</h1>
            <input value={password} type="text" onChange={(e)=>setPassword(e.target.value)}/>
            <button type="submit">Submit</button>
        </form>
    </div>
)
    
}