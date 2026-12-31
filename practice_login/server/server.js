import express from 'express';
import cors from 'cors';

const app = express();

app.use(cors());
app.use(express.json());
const PORT = 5003;

const USERS = [
  { username: 'user1', password: '111', role: 'home_only', name: 'User One' },
  { username: 'user2', password: '222', role: 'materials_only', name: 'User Two' },
  { username: 'user3', password: '333', role: 'admin', name: 'User Three' },
];

app.post('/login',(req,res)=>{
    const {username, password} = req.body;

    const foundUser = USERS.find((u)=>(u.username === username && u.password === password))
    if(!foundUser){
        return res.status(401).json({
            message : 'user not found'}
        )
    }
    res.json({
        success: true,
    user: {
      username: foundUser.username,
      name: foundUser.name,
      role: foundUser.role,
    }
})
})

app.listen(PORT, ()=>{
    console.log(`running on http://localhost:${PORT}`);
})