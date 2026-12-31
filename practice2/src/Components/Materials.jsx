import { useEffect, useState } from "react";


export default function Materials(){
    const [data,setdata] = useState([]);


useEffect(()=>{
    async function load(){
        const result = await fetch("http://localhost:5002/materials");
        const loaded = await result.json();
        setdata(loaded.data);
        console.log(loaded.data);
    
    }
    load(); 
},[])


return(
    <div>
        {data.map((item)=>(
            <p key = {item.id}>{item?.names}</p>
        ))}

    </div>
)

    
}