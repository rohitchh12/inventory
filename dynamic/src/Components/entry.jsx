import { useContext } from 'react';
import { Navigate } from 'react-router-dom';
import { UserContext } from '../main.jsx';

export default function entry(){
const { user } = useContext(UserContext);   
    if (!user) {
    return <Navigate to="/" replace />;
  }
return(
    <>
    <h1>Entry page</h1>
    </>
)    
}