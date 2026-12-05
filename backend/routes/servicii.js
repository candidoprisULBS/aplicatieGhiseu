import { Router } from 'express';
import pool from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateId, validateService } from '../middleware/validate.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const showAll = req.session.user?.rol === 'admin';
    const [rows] = await pool.execute(
      `SELECT id, nume, prefix, descriere, activ
       FROM servicii ${showAll ? '' : 'WHERE activ = TRUE'}
       ORDER BY nume`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAdmin, validateService, async (req, res, next) => {
  try {
    const { nume, prefix, descriere, activ } = req.body;
    const [result] = await pool.execute(
      'INSERT INTO servicii (nume, prefix, descriere, activ) VALUES (?, ?, ?, ?)',
      [nume, prefix, descriere, activ]
    );
    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAdmin, validateId, validateService, async (req, res, next) => {
  try {
    const { nume, prefix, descriere, activ } = req.body;
    const [result] = await pool.execute(
      'UPDATE servicii SET nume = ?, prefix = ?, descriere = ?, activ = ? WHERE id = ?',
      [nume, prefix, descriere, activ, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Serviciul nu a fost găsit.' });
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAdmin, validateId, async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM servicii WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Serviciul nu a fost găsit.' });
    res.json({ mesaj: 'Serviciul a fost șters.' });
  } catch (error) {
    next(error);
  }
});

export default router;
