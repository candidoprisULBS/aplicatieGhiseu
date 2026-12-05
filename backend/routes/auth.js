import { Router } from 'express';
import bcrypt from 'bcryptjs';
import pool from '../config/db.js';

const router = Router();

router.post('/login', async (req, res, next) => {
  try {
    const { username, password } = req.body ?? {};
    if (typeof username !== 'string' || !username.trim() || username.trim().length > 50 ||
        typeof password !== 'string' || password.length < 1 || password.length > 200) {
      return res.status(400).json({ mesaj: 'Introduceți numele de utilizator și parola.' });
    }

    const [rows] = await pool.execute(
      `SELECT u.id, u.username, u.parola_hash, u.rol, u.ghiseu_id,
              g.numar_ghiseu, g.status AS ghiseu_status, g.serviciu_id,
              s.nume AS serviciu_nume
       FROM utilizatori u
       LEFT JOIN ghisee g ON g.id = u.ghiseu_id
       LEFT JOIN servicii s ON s.id = g.serviciu_id
       WHERE u.username = ?`,
      [username.trim()]
    );
    if (!rows.length || !(await bcrypt.compare(password, rows[0].parola_hash))) {
      return res.status(401).json({ mesaj: 'Numele de utilizator sau parola sunt incorecte.' });
    }

    const row = rows[0];
    const user = {
      id: row.id,
      username: row.username,
      rol: row.rol,
      ghiseu_id: row.ghiseu_id,
      ...(row.ghiseu_id ? {
        ghiseu: {
          id: row.ghiseu_id,
          numar_ghiseu: row.numar_ghiseu,
          status: row.ghiseu_status,
          serviciu_id: row.serviciu_id,
          serviciu_nume: row.serviciu_nume
        }
      } : {})
    };
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.user = user;
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.json({ user });
      });
    });
  } catch (error) {
    next(error);
  }
});

router.post('/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('queue.sid');
    res.json({ mesaj: 'V-ați deconectat.' });
  });
});

router.get('/me', (req, res) => {
  if (!req.session.user) return res.status(401).json({ mesaj: 'Nu există o sesiune activă.' });
  res.json({ user: req.session.user });
});

export default router;
