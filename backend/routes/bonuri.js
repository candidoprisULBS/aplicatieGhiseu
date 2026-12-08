import { Router } from 'express';
import pool from '../config/db.js';
import {
  requireAdmin,
  requireOperator,
  requireOperatorOrAdmin
} from '../middleware/auth.js';
import {
  validateId,
  validateTicketCreate,
  validateTicketStatus
} from '../middleware/validate.js';

const router = Router();

router.get('/', async (req, res, next) => {
  try {
    const [inDesfasurare] = await pool.execute(
      `SELECT b.id, b.cod_bon, b.serviciu_id, b.ghiseu_id, b.status,
              b.created_at, b.chemat_la, g.numar_ghiseu,
              g.status AS ghiseu_status, s.nume AS serviciu_nume
       FROM bonuri b
       JOIN ghisee g ON g.id = b.ghiseu_id
       JOIN servicii s ON s.id = b.serviciu_id
       WHERE b.status = 'in_desfasurare'
       ORDER BY b.chemat_la`
    );
    const [inAsteptare] = await pool.execute(
      `SELECT b.id, b.cod_bon, b.serviciu_id, b.status, b.created_at,
              s.nume AS serviciu_nume, s.prefix AS serviciu_prefix
       FROM bonuri b JOIN servicii s ON s.id = b.serviciu_id
       WHERE b.status = 'in_asteptare'
       ORDER BY b.created_at, b.id`
    );
    const result = { in_desfasurare: inDesfasurare, in_asteptare: inAsteptare };
    if (req.session.user?.rol === 'admin') {
      const filters = [];
      const values = [];
      if (req.query.status !== undefined) {
        const statuses = ['in_asteptare', 'in_desfasurare', 'finalizat', 'anulat'];
        if (!statuses.includes(req.query.status)) {
          return res.status(400).json({ mesaj: 'Filtrul de status nu este valid.' });
        }
        filters.push('b.status = ?');
        values.push(req.query.status);
      }
      if (req.query.serviciu_id !== undefined) {
        if (!/^[1-9]\d*$/.test(String(req.query.serviciu_id))) {
          return res.status(400).json({ mesaj: 'Filtrul de serviciu trebuie să fie un ID valid.' });
        }
        filters.push('b.serviciu_id = ?');
        values.push(Number(req.query.serviciu_id));
      }
      const [istoric] = await pool.execute(
        `SELECT b.id, b.cod_bon, b.serviciu_id, b.ghiseu_id, b.status,
                b.created_at, b.chemat_la, b.finalizat_la,
                s.nume AS serviciu_nume, g.numar_ghiseu
         FROM bonuri b
         JOIN servicii s ON s.id = b.serviciu_id
         LEFT JOIN ghisee g ON g.id = b.ghiseu_id
         ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
         ORDER BY b.created_at DESC, b.id DESC`,
        values
      );
      result.istoric = istoric;
    }
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post('/', validateTicketCreate, async (req, res, next) => {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [services] = await connection.execute(
      'SELECT id, nume, prefix FROM servicii WHERE id = ? AND activ = TRUE FOR UPDATE',
      [req.body.serviciu_id]
    );
    if (!services.length) {
      await connection.rollback();
      return res.status(404).json({ mesaj: 'Serviciul nu există sau nu este activ.' });
    }
    const service = services[0];
    const [openCounters] = await connection.execute(
      `SELECT id FROM ghisee
       WHERE serviciu_id = ? AND status = 'deschis'
       FOR UPDATE`,
      [service.id]
    );
    if (!openCounters.length) {
      await connection.rollback();
      return res.status(400).json({
        mesaj: 'Ghișeul este momentan închis. Nu se pot elibera bonuri de ordine.'
      });
    }
    const [counts] = await connection.execute(
      `SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(cod_bon, '-', -1) AS UNSIGNED)), 0) AS total
       FROM bonuri
       WHERE serviciu_id = ? AND created_at >= CURDATE()
         AND created_at < CURDATE() + INTERVAL 1 DAY`,
      [service.id]
    );
    const sequence = Number(counts[0].total) + 1;
    const cod_bon = `${service.prefix}-${String(sequence).padStart(3, '0')}`;
    const [result] = await connection.execute(
      'INSERT INTO bonuri (cod_bon, serviciu_id) VALUES (?, ?)',
      [cod_bon, service.id]
    );
    const [waiting] = await connection.execute(
      `SELECT COUNT(*) AS total FROM bonuri
       WHERE serviciu_id = ? AND status = 'in_asteptare' AND id < ?`,
      [service.id, result.insertId]
    );
    await connection.commit();
    res.status(201).json({
      id: result.insertId,
      cod_bon,
      serviciu_id: service.id,
      serviciu_nume: service.nume,
      status: 'in_asteptare',
      created_at: new Date(),
      people_ahead: Number(waiting[0].total)
    });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    connection?.release();
  }
});

router.patch('/cheama-urmatorul', requireOperator, async (req, res, next) => {
  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [counters] = await connection.execute(
      `SELECT g.id, g.status, g.serviciu_id, s.activ
       FROM ghisee g JOIN servicii s ON s.id = g.serviciu_id
       WHERE g.id = ? FOR UPDATE`,
      [req.session.user.ghiseu_id]
    );
    if (!counters.length) {
      await connection.rollback();
      return res.status(404).json({ mesaj: 'Ghișeul operatorului nu a fost găsit.' });
    }
    const counter = counters[0];
    if (counter.status !== 'deschis') {
      await connection.rollback();
      return res.status(409).json({ mesaj: 'Ghișeul este închis.' });
    }
    if (!counter.activ) {
      await connection.rollback();
      return res.status(409).json({ mesaj: 'Serviciul ghișeului este dezactivat.' });
    }

    await connection.execute(
      `UPDATE bonuri SET status = 'finalizat', finalizat_la = NOW()
       WHERE ghiseu_id = ? AND status = 'in_desfasurare'`,
      [counter.id]
    );
    const [tickets] = await connection.execute(
      `SELECT id, cod_bon, serviciu_id FROM bonuri
       WHERE serviciu_id = ? AND status = 'in_asteptare'
       ORDER BY created_at, id LIMIT 1 FOR UPDATE`,
      [counter.serviciu_id]
    );
    if (!tickets.length) {
      await connection.commit();
      return res.json({ bon: null, mesaj: 'Nu există bonuri în așteptare pentru acest serviciu.' });
    }
    const ticket = tickets[0];
    await connection.execute(
      `UPDATE bonuri SET status = 'in_desfasurare', ghiseu_id = ?, chemat_la = NOW()
       WHERE id = ?`,
      [counter.id, ticket.id]
    );
    const [updated] = await connection.execute(
      `SELECT b.id, b.cod_bon, b.serviciu_id, b.ghiseu_id, b.status, b.chemat_la,
              g.numar_ghiseu, s.nume AS serviciu_nume
       FROM bonuri b JOIN ghisee g ON g.id = b.ghiseu_id
       JOIN servicii s ON s.id = b.serviciu_id WHERE b.id = ?`,
      [ticket.id]
    );
    await connection.commit();
    res.json({ bon: updated[0] });
  } catch (error) {
    if (connection) await connection.rollback();
    next(error);
  } finally {
    connection?.release();
  }
});

router.patch('/:id/status', requireOperatorOrAdmin, validateId, validateTicketStatus, async (req, res, next) => {
  try {
    const [tickets] = await pool.execute(
      'SELECT id, ghiseu_id, status FROM bonuri WHERE id = ?',
      [req.params.id]
    );
    if (!tickets.length) return res.status(404).json({ mesaj: 'Bonul nu a fost găsit.' });
    const ticket = tickets[0];
    if (req.session.user.rol === 'operator' &&
        (ticket.ghiseu_id !== req.session.user.ghiseu_id || ticket.status !== 'in_desfasurare')) {
      return res.status(403).json({ mesaj: 'Puteți modifica doar bonul curent de la ghișeul asociat.' });
    }
    const [result] = await pool.execute(
      'UPDATE bonuri SET status = ?, finalizat_la = NOW() WHERE id = ?',
      [req.body.status, req.params.id]
    );
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Bonul nu a fost găsit.' });
    res.json({ id: req.params.id, status: req.body.status });
  } catch (error) {
    next(error);
  }
});

router.delete('/:id', requireAdmin, validateId, async (req, res, next) => {
  try {
    const [result] = await pool.execute('DELETE FROM bonuri WHERE id = ?', [req.params.id]);
    if (!result.affectedRows) return res.status(404).json({ mesaj: 'Bonul nu a fost găsit.' });
    res.json({ mesaj: 'Bonul a fost șters din istoric.' });
  } catch (error) {
    next(error);
  }
});

export default router;
