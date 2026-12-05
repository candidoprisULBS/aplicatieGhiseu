import { Router } from 'express';
import pool from '../config/db.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import {
  validateCounter,
  validateCounterStatus,
  validateId
} from '../middleware/validate.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const [rows] = await pool.execute(
      `SELECT g.id, g.numar_ghiseu, g.serviciu_id, g.status,
              s.nume AS serviciu_nume, s.prefix AS serviciu_prefix
       FROM ghisee g JOIN servicii s ON s.id = g.serviciu_id
       ORDER BY g.id`
    );
    res.json(rows);
  } catch (error) {
    next(error);
  }
});

router.post('/', requireAdmin, validateCounter, async (req, res, next) => {
  try {
    const { numar_ghiseu, serviciu_id, status } = req.body;
    const [services] = await pool.execute('SELECT id FROM servicii WHERE id = ?', [serviciu_id]);
    if (!services.length) return res.status(404).json({ mesaj: 'Serviciul selectat nu există.' });
    const [result] = await pool.execute(
      'INSERT INTO ghisee (numar_ghiseu, serviciu_id, status) VALUES (?, ?, ?)',
      [numar_ghiseu, serviciu_id, status]
    );
    res.status(201).json({ id: result.insertId, ...req.body });
  } catch (error) {
    next(error);
  }
});

router.put('/:id', requireAdmin, validateId, validateCounter, async (req, res, next) => {
  try {
    const { numar_ghiseu, serviciu_id, status } = req.body;
    const [services] = await pool.execute('SELECT id FROM servicii WHERE id = ?', [serviciu_id]);
    if (!services.length) return res.status(404).json({ mesaj: 'Serviciul selectat nu există.' });
    const [result] = await pool.execute(
      'UPDATE ghisee SET numar_ghiseu = ?, serviciu_id = ?, status = ? WHERE id = ?',
      [numar_ghiseu, serviciu_id, status, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Ghișeul nu a fost găsit.' });
    res.json({ id: req.params.id, ...req.body });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAdmin, validateId, async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM ghisee WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Ghișeul nu a fost găsit.' });
    res.json({ mesaj: 'Ghișeul a fost șters.' });
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/status', requireAuth, validateId, validateCounterStatus, async (req, res, next) => {
  try {
    const [rows] = await pool.execute('SELECT id FROM ghisee WHERE id = ?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ mesaj: 'Ghișeul nu a fost găsit.' });
    const user = req.session.user;
    if (user.rol !== 'admin' && (user.rol !== 'operator' || user.ghiseu_id !== req.params.id)) {
      return res.status(403).json({ mesaj: 'Puteți modifica doar statusul ghișeului asociat.' });
    }
    await pool.execute('UPDATE ghisee SET status = ? WHERE id = ?', [req.body.status, req.params.id]);
    if (user.rol === 'operator' && user.ghiseu) {
      user.ghiseu.status = req.body.status;
    }
    res.json({ id: req.params.id, status: req.body.status });
  } catch (error) {
    next(error);
  }
});

export default router;
