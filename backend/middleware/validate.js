export function validateService(req, res, next) {
  const { nume, prefix, descriere, activ } = req.body ?? {};
  const errors = [];
  if (typeof nume !== 'string' || !nume.trim() || nume.trim().length > 100) {
    errors.push('Numele este obligatoriu și trebuie să aibă cel mult 100 de caractere.');
  }
  if (typeof prefix !== 'string' || !/^[A-Z]{1,3}$/.test(prefix)) {
    errors.push('Prefixul trebuie să conțină între 1 și 3 litere mari.');
  }
  if (descriere !== undefined && descriere !== null && typeof descriere !== 'string') {
    errors.push('Descrierea trebuie să fie text.');
  }
  if (activ !== undefined && typeof activ !== 'boolean' && activ !== 0 && activ !== 1) {
    errors.push('Câmpul activ trebuie să fie boolean.');
  }
  if (errors.length) return res.status(400).json({ mesaj: errors.join(' ') });
  req.body = {
    nume: nume.trim(),
    prefix,
    descriere: descriere?.trim() || null,
    activ: activ === undefined ? true : Boolean(activ)
  };
  next();
}

export function validateCounter(req, res, next) {
  const { numar_ghiseu, serviciu_id, status } = req.body ?? {};
  const errors = [];
  if (typeof numar_ghiseu !== 'string' || !numar_ghiseu.trim() || numar_ghiseu.trim().length > 20) {
    errors.push('Numărul ghișeului este obligatoriu și poate avea cel mult 20 de caractere.');
  }
  if (!Number.isInteger(Number(serviciu_id)) || Number(serviciu_id) < 1) {
    errors.push('Selectați un serviciu valid.');
  }
  if (status !== undefined && !['deschis', 'inchis'].includes(status)) {
    errors.push('Statusul ghișeului trebuie să fie deschis sau inchis.');
  }
  if (errors.length) return res.status(400).json({ mesaj: errors.join(' ') });
  req.body = {
    numar_ghiseu: numar_ghiseu.trim(),
    serviciu_id: Number(serviciu_id),
    status: status ?? 'deschis'
  };
  next();
}

export function validateId(req, res, next) {
  if (!/^[1-9]\d*$/.test(req.params.id)) {
    return res.status(400).json({ mesaj: 'Identificatorul trebuie să fie un număr pozitiv.' });
  }
  req.params.id = Number(req.params.id);
  next();
}

export function validateTicketCreate(req, res, next) {
  const { serviciu_id } = req.body ?? {};
  if (!Number.isInteger(Number(serviciu_id)) || Number(serviciu_id) < 1) {
    return res.status(400).json({ mesaj: 'Selectați un serviciu valid.' });
  }
  req.body.serviciu_id = Number(serviciu_id);
  next();
}

export function validateTicketStatus(req, res, next) {
  const { status } = req.body ?? {};
  if (!['finalizat', 'anulat'].includes(status)) {
    return res.status(400).json({ mesaj: 'Statusul permis este finalizat sau anulat.' });
  }
  next();
}

export function validateCounterStatus(req, res, next) {
  const { status } = req.body ?? {};
  if (!['deschis', 'inchis'].includes(status)) {
    return res.status(400).json({ mesaj: 'Statusul ghișeului trebuie să fie deschis sau inchis.' });
  }
  next();
}
