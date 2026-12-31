import { useState,useEffect } from "react";
// src/main.jsx or src/App.jsx
import "./index.css";

export default function App(){

const [data, setData] = useState(null);
const [materials, setMaterials] = useState([]);


useEffect(()=>{
async function load(){
  const result = await fetch("http://localhost:5001/api/test")
  const loaded = await result.json();

  setData(loaded);
}

async function load_pardhaan(){
  const res = await fetch("http://localhost:5001/api/materials")
  const result1 = await res.json();
  setMaterials(result1.data);
}
load();
load_pardhaan();
},[])

return(
 
  <div className="p-6">
    <div className="flex border rounded-xl p-8 border-radius">
    <h1>ghoda + cheeta</h1>
  <p className="ml-9 bg-red border">{data?.Message}</p>
  </div>

  <h1 className="bg-blue text-xl border rounded-xl p-8  bg-red">databasse wala data</h1>




        <table>
          <thead>
            <tr>
            <th>Material Code</th>
            <th>Material Name</th>
            <th>Quantity</th>
            <th>Unit</th>
            <th>Movement_date</th>
            </tr>
          </thead>
          <tbody>
            {materials.map((item) => (
              <tr key={item.id || index}>
            <td>{item.itemCode}</td>
            <td>{item.mname}</td>
            <td>{item.quantity}</td>
            <td>{item.unit}</td>
<td>{item.indate ? new Date(item.indate).toLocaleString() : "—"}</td>           </tr> 
            ))}
            
          </tbody>
        </table>



  </div>
  
)

}
