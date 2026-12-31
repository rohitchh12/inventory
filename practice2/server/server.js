import express from 'express';
import cors from 'cors';
import {pool} from './db.js'

const app = express();

app.use(cors());
app.use(express.json());

const PORT = 5002;

// Add this in server/server.js

const USERS = [
  { username: 'user1', password: '111', role: 'home_only', name: 'User One' },
  { username: 'user2', password: '222', role: 'materials_only', name: 'User Two' },
  { username: 'user3', password: '333', role: 'admin', name: 'User Three' },
];

app.post('/login', (req, res) => {
  const { username, password } = req.body;

  const foundUser = USERS.find(
    (u) => u.username === username && u.password === password
  );

  if (!foundUser) {
    return res.status(401).json({
      success: false,
      message: 'Invalid username or password',
    });
  }

  // Never return the password back to client
  res.json({
    success: true,
    user: {
      username: foundUser.username,
      name: foundUser.name,
      role: foundUser.role,
    },
  });
});


app.get("/test", (req,res)=>{
    res.json({
        message : 'Test Fetched'
    });
});

app.get("/materials", async (req,res)=>{
 try{const result = await pool.query(
    `select * from materials where items_group = 'Wood'`    
 )
 const wood = result.rows.map((row)=>({
    id : row.id,        
    code : row.item_code,
    names : row.item_details,
    unit : row.unit
 }));
 res.json({
    success : true,
    data : wood,
 });

 }catch(e){
    console.log((e))
    res.status(500).json({
        success : false,
        error : e.message,
    });
 }

})

app.listen(PORT,()=>{
    console.log(`Running on http://localhost:${PORT}`);
})