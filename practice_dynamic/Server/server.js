import express from 'express';
import cors from 'cors';
import { pool } from './db.js';

const app = express();

const users = [{ username : 'rohit123', password : '1212', role :'veneer'},
    {username : 'isha123', password : '1234', role : 'wood'}
]

app.use(cors());
app.use(express.json());
const PORT = 5004;

app.use('/test',(req,res) =>{
    res.json({
        message : "Test Success"
    })
});

app.post('/login',(req,res)=>{
    const {username, password} = req.body;
    const foundUser = users.find((u)=>u.username === username && u.password ===password);
    if(!foundUser){
        return res.status(401).json({
            success : false,
            message : 'wrong credentials'
        });
    }
    res.json({
        success : true,
        user : {
            username : foundUser.username,
            password : foundUser.password,
            role : foundUser.role
        }
    })
})


app.get(('/rohit'),async (req,res)=>{
    const result = await pool.query(`select * from materials where items_group = 'Veneer'`);
    const data = result.rows.map((item)=>({
        id : item.id,
        code : item.item_code,
        names : item.item_details
    }));
    res.json(data);
})

app.listen(PORT,()=>{
    console.log(`running on http://localhost:${PORT}`);
})