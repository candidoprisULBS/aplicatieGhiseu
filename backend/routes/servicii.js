import { Router } from 'express';
import pool from '../config/db.js';
import { requireAdmin } from '../middleware/auth.js';
import { validateId, validateService } from '../middleware/validate.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const showAll = req.session.user?.rol === 'admin';
    const [rows] = await pool.execute(
      `SELECT s.id, s.nume, s.prefix, s.descriere, s.activ,
              g.id AS ghiseu_id, g.numar_ghiseu, g.status AS ghiseu_status
       FROM servicii s
       LEFT JOIN ghisee g ON g.serviciu_id = s.id
       ${showAll ? '' : 'WHERE s.activ = TRUE'}
       ORDER BY s.nume, g.id`
    );
    const services = new Map();
    for (const row of rows) {
      if (!services.has(row.id)) {
        services.set(row.id, {
          id: row.id,
          nume: row.nume,
          prefix: row.prefix,
          descriere: row.descriere,
          activ: row.activ,
          este_deschis: false,
          ghisee: []
        });
      }
      if (row.ghiseu_id !== null) {
        const service = services.get(row.id);
        service.ghisee.push({
          id: row.ghiseu_id,
          numar_ghiseu: row.numar_ghiseu,
          status: row.ghiseu_status
        });
        if (row.ghiseu_status === 'deschis') service.este_deschis = true;
      }
    }
    res.json([...services.values()]);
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
