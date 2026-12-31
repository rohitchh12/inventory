import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';

import { query } from './db.js';
import { authenticateToken, authorizeRoles } from '../middleware/auth.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 5005;

// --- AUTH ROUTES ---

// Register: Hash password and insert into Postgres
app.post('/register', async (req, res) => {
  try {
    const { username, password, role } = req.body;

    if (!username || !password) {
      return res.status(400).json({ success: false, message: 'Username and password required' });
    }

    // Check if user already exists
    const userCheck = await query('SELECT id FROM users WHERE username = $1', [username]);
    if (userCheck.rows.length > 0) {
      return res.status(400).json({ success: false, message: 'Username already taken' });
    }

    // Hash password with salt round 10
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    // Insert user into PostgreSQL
    const assignedRole = role || 'veneer';
    const insertResult = await query(
      'INSERT INTO users (username, password, role) VALUES ($1, $2, $3) RETURNING id, username, role',
      [username, hashedPassword, assignedRole]
    );

    const newUser = insertResult.rows[0];

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: newUser
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// Login: Compare password and return JWT
app.post('/login', async (req, res) => {
  try {
    const { username, password } = req.body;

    // Fetch user by username
    const result = await query('SELECT * FROM users WHERE username = $1', [username]);
    if (result.rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    const user = result.rows[0];

    // Validate password
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // Generate JWT
    const token = jwt.sign(
      { id: user.id, username: user.username, role: user.role },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    );

    return res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      },
      message: `Logged in as ${user.username}`
    });
  } catch (error) {
    return res.status(500).json({ success: false, message: error.message });
  }
});

// --- PROTECTED ROUTES ---

// Accessible by any valid logged-in user
app.get('/profile', authenticateToken, (req, res) => {
  res.json({
    success: true,
    message: `Hello ${req.user.username}`,
    user: req.user
  });
});

// Accessible ONLY by users with role 'veneer'
app.get('/veneer-data', authenticateToken, authorizeRoles('veneer'), (req, res) => {
  res.json({
    success: true,
    data: 'Top secret veneer production logs'
  });
});

// Accessible ONLY by users with role 'wood' or 'admin'
app.get('/wood-data', authenticateToken, authorizeRoles('wood', 'admin'), (req, res) => {
  res.json({
    success: true,
    data: 'Top secret wood inventory logs'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});