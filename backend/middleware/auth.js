export function requireAuth(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ mesaj: 'Autentificarea este necesară.' });
  }
  next();
}

export function requireAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ mesaj: 'Autentificarea este necesară.' });
  }
  if (req.session.user.rol !== 'admin') {
    return res.status(403).json({ mesaj: 'Acces permis doar administratorului.' });
  }
  next();
}

export function requireOperator(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ mesaj: 'Autentificarea este necesară.' });
  }
  if (req.session.user.rol !== 'operator') {
    return res.status(403).json({ mesaj: 'Acces permis doar operatorilor.' });
  }
  next();
}

export function requireOperatorOrAdmin(req, res, next) {
  if (!req.session.user) {
    return res.status(401).json({ mesaj: 'Autentificarea este necesară.' });
  }
  if (!['operator', 'admin'].includes(req.session.user.rol)) {
    return res.status(403).json({ mesaj: 'Nu aveți permisiunea necesară.' });
  }
  next();
}
