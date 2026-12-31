import express from 'express'
import cors from 'cors'
import { pool } from './db.js';
import jwt from 'jsonwebtoken';


const JWT_KEY = '41d98ad2c7b640187d1e0a86bba3940e1ef1600c5ea101070c0ef920ed8d854fa63b09fbf841c691ec14fca325a8ed1c49d485f307243c541e31a3749d1911ef';

const app = express();

app.use(cors());
app.use(express.json());

const PORT = 5006;


function verifyToken(req, res, next){
const authHeader = req.headers['authorization'];
const token = authHeader && authHeader.split(' ')[1];
if(!token){
    return res.status(401).json({
        message : "access denied",
        success : false,
    });
}
try{
        const decoded = jwt.verify(token, JWT_KEY);
        req.user = decoded;
        next();
    }catch(err){
        console.log(err)

    }
}


app.get('/',(req,res)=>{
    res.json({
        message : 'test done',
        success : true,
    }
    )
})

app.post('/login', async (req,res)=>{
    const {username, password} = req.body;

    if (!username || !password){
        return res.json({
            message : 'username and password are required',
            success : false,

        })
    }
    try{
        const user_fetch = await pool.query(`select * from users where username = $1 AND password = crypt($2, password)`,[username, password]);
        if(user_fetch.rows.length === 0){
            return res.json({
                message : 'incorrect password or username',
                success : false,
            })
            
        }
const user = user_fetch.rows[0];
        const token = jwt.sign(
        {id : user.id, username : user.username, role : user.role},
        JWT_KEY,
        {expiresIn : '2h'}
    );

    res.json({
        status : 200,
        message : `welcome ${username}`,
        success : true,
        token,
        user    

    })

    }catch(err){
        console.log(err);
        return res.status(500).json({
            status : 500,
            message : 'internal server error',
            success : false,
        })
    }
    
    
})

app.get('/entry', verifyToken, (req, res) => {
  res.json({
    message: `Secret entry data unlocked for ${req.user.username} (${req.user.role})`,
    success: true,
  });
});

app.listen(PORT, ()=>{
    console.log(`running on http://localhost:${PORT}`)
})