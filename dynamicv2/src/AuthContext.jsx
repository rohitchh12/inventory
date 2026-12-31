import { createContext, useState } from "react";

export const AuthContext = createContext();

export function AuthProvider({children}){
    const [token, setToken] = useState(()=>{localStorage.getItem('token')});
    const [user, setUser] = useState(()=>{localStorage.getItem('user')});

function login(newToken, newUser){
    localStorage.setItem('token', newToken);
    localStorage.setItem('user', newUser);
    setToken(newToken);
    setUser(newUser);
}

function logout(){
localStorage.removeItem('token');
localStorage.removeItem('user');
setToken(null);
setUser(null);
}

return(
    <AuthContext.Provider value={{login, logout, token, user}}>
        {children}
    </AuthContext.Provider>
)

}