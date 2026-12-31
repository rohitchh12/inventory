import { useState, useEffect } from "react";



export default function Rohit(){

    const [load, setLoad] = useState(null);

    useEffect(()=>{
        async function load_test(){
            const result = await fetch("http://localhost:5005/test")
            const loaded = await result.json();
            setLoad(loaded);
        }        
        load_test();
    },[])
return(
    <div>
        {load?.message}
    </div>
)

    
}
