    import { useState, useEffect } from "react";
    export default function Rohit(){
    const [veneer,setveneer] = useState([]);


    useEffect(()=>{
        async function load(){
        const result = await fetch("http://localhost:5004/rohit");
        const res = await result.json();
        console.log(res);
        setveneer(res);
        }
    load();

    },[])

    return(
        <div>
                <h1>Hi Rohit, below are veneer details </h1>
                <table>        
                    <thead>    
                    <tr>
                        <td>item code</td>
                        <td>item name </td>
                    </tr>
                    </thead>
                    <tbody>
                    
                    {veneer.map((item)=>(
                        <tr key={item.id}>
                        <td>
                            {item.code}
                        </td>
                        <td>
                            {item.names}
                        </td>
                        </tr>
                    ))}
                    </tbody>
                
                </table>

        </div>
    )


    }