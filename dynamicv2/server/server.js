import express from 'express';
import cors from 'cors';
import { pool } from './db.js';
import jwt from 'jsonwebtoken'

const app = express();
app.use(cors());
app.use(express.json());

const PORT = 5007;

const JWT_SECRET = '41d98ad2c7b640187d1e0a86bba3940e1ef1600c5ea101070c0ef920ed8d854fa63b09fbf841c691ec14fca325a8ed1c49d485f307243c541e31a3749d1911ef';

function verifyToken(req,res,next){
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if(!token){
        return res.status(401).json({
            success : false,
            message : 'Access Denied X'
        })
    }

    try {
        const verified = jwt.verify(token,JWT_SECRET);
        req.user = verified;
        next();
    }catch(err){
        return res.status(401).json({success : false, message : 'invalid token'})
    }
}

app.get('/test',verifyToken,(req,res)=>{
    res.json({
        message : 'test fetched',
        success : true,
        status : 200,
    })
})

app.post('/login',async (req,res)=>{
    const {username, password} = req.body;
    if(!username || !password){
        return res.json({
            success : false,
            message : 'password and username are required',
            status : 401
        })
    }


    try{ const users = await pool.query(`select * from users where username = $1 AND password = crypt($2,password)`,[username,password]);
    if(users.rows.length == 0){
       return res.json({
        success : false,
        message : 'incorrect password or username'
       })
        }

        const user = users.rows[0];
      const token = jwt.sign({username : user.username }, JWT_SECRET, {expiresIn: '1h'})
    res.json({
        success : true,
        message : `backend says okay - ${username}`,
        user : user.username,
        token : token 
    })
    
    }catch(err){
        console.log(err)
        return res.json({
            success : false,
            message : 'internal error',
            status : 500,
        })
    }


})


app.listen(PORT, ()=>{
    console.log(`running on http://localhost:${PORT}`)
})