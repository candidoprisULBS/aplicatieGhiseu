import 'dotenv/config';
import express from 'express';
import session from 'express-session';
import cors from 'cors';
import pool from './config/db.js';
import authRoutes from './routes/auth.js';
import serviceRoutes from './routes/servicii.js';
import counterRoutes from './routes/ghisee.js';
import ticketRoutes from './routes/bonuri.js';

if (!process.env.SESSION_SECRET) {
  throw new Error('Variabila SESSION_SECRET trebuie configurată în backend/.env.');
}

const app = express();
const port = Number(process.env.PORT) || 3000;

app.use(cors({
  origin: 'http://localhost:5173',
  credentials: true
}));
app.use(express.json({ limit: '20kb' }));
app.use(session({
  name: 'queue.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 8 * 60 * 60 * 1000
  }
}));

app.get('/api/health', async (req, res, next) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok' });
  } catch (error) {
    next(error);
  }
});
app.use('/api/auth', authRoutes);
app.use('/api/servicii', serviceRoutes);
app.use('/api/ghisee', counterRoutes);
app.use('/api/bonuri', ticketRoutes);

app.use((req, res) => {
  res.status(404).json({ mesaj: 'Ruta solicitată nu există.' });
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error.status === 400 || error.status === 413) {
    return res.status(error.status).json({ mesaj: 'Datele trimise nu sunt valide sau depășesc limita permisă.' });
  }
  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ mesaj: 'Există deja o înregistrare cu aceeași valoare unică.' });
  }
  if (error.code === 'ER_ROW_IS_REFERENCED_2' || error.code === 'ER_ROW_IS_REFERENCED') {
    return res.status(409).json({ mesaj: 'Înregistrarea este folosită de alte date și nu poate fi ștearsă.' });
  }
  if (error.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(400).json({ mesaj: 'Referința către un serviciu sau ghișeu nu este validă.' });
  }
  res.status(500).json({ mesaj: 'A apărut o eroare internă. Încercați din nou.' });
});

app.listen(port, () => {
  console.log(`API pornit la http://localhost:${port}`);
});
