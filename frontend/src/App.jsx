import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { Brand, Button, EmptyState, Field, Icon, Modal, Notice, Spinner, StatusPill } from './components.jsx';

const prettyStatus = (status) => ({
  in_desfasurare: 'În desfășurare',
  in_asteptare: 'În așteptare',
  finalizat: 'Finalizat',
  anulat: 'Anulat',
  deschis: 'Deschis',
  activ: 'Deschis',
  inchis: 'Închis',
}[status] || status || '—');
const isServiceActive = (service) => service.activ === true || service.activ === 1 || service.activ === '1';
const isServiceOpen = (service) =>
  service.este_deschis === true || service.este_deschis === 1 || service.este_deschis === '1';
const closedCounterNames = (service) =>
  (service.ghisee || []).filter((counter) => counter.status !== 'deschis')
    .map((counter) => counter.numar_ghiseu);

function useRemote(load, dependencies = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const refresh = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    try {
      const result = await load();
      setData(result);
      setError('');
      return result;
    } catch (err) {
      setError(err.message || 'A apărut o eroare.');
      return null;
    } finally {
      if (!quiet) setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, dependencies);
  useEffect(() => { refresh(); }, [refresh]);
  return { data, setData, error, setError, loading, refresh };
}

function routeFromPath() {
  const path = window.location.pathname;
  if (path === '/afisaj') return 'afisaj';
  if (path === '/login') return 'login';
  if (path === '/operator') return 'operator';
  if (path === '/admin') return 'admin';
  return 'kiosk';
}

function App() {
  const [user, setUser] = useState(null);
  const [authReady, setAuthReady] = useState(false);
  const [screen, setScreen] = useState(routeFromPath);
  const [authError, setAuthError] = useState('');

  function navigate(path) {
    window.history.pushState({}, '', path);
    setScreen(routeFromPath());
  }

  useEffect(() => {
    api.me().then((result) => {
      setUser(result?.user || null);
    }).catch((error) => {
      if (error.message !== 'Nu există o sesiune activă.') setAuthError(error.message);
    }).finally(() => setAuthReady(true));
  }, []);
  useEffect(() => {
    const handlePopState = () => setScreen(routeFromPath());
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);
  useEffect(() => {
    if (user && screen === 'login') navigate(user.rol === 'admin' ? '/admin' : '/operator');
  }, [user, screen]);

  async function handleLogin(username, password) {
    setAuthError('');
    try {
      const result = await api.login(username, password);
      const authenticated = result?.user ? result : await api.me();
      setUser(authenticated?.user || null);
      navigate(authenticated?.user?.rol === 'admin' ? '/admin' : '/operator');
    } catch (error) {
      setAuthError(error.message || 'Autentificarea nu a reușit.');
    }
  }

  async function handleLogout() {
    try {
      await api.logout();
    } catch (error) {
      setAuthError(error.message);
    } finally {
      setUser(null);
      navigate('/kiosk');
    }
  }

  if (!authReady) return <div className="boot-screen"><Brand /><Spinner label="Se verifică sesiunea..." /></div>;
  if (user && (screen === 'admin' || screen === 'operator')) {
    return <Dashboard user={user} onLogout={handleLogout} onAuthError={setAuthError} authError={authError} onPublicView={navigate} />;
  }
  if (screen === 'login' || screen === 'admin' || screen === 'operator') {
    return <Login onLogin={handleLogin} error={authError} onBack={() => { setAuthError(''); navigate('/kiosk'); }} />;
  }
  return <PublicApp
    onNavigate={navigate}
    user={user}
    authError={authError}
    onAuthError={setAuthError}
    onDashboard={() => navigate(user?.rol === 'admin' ? '/admin' : '/operator')}
    onLogin={() => { setAuthError(''); navigate('/login'); }}
  />;
}

function PublicApp({ onNavigate, user, authError, onAuthError, onDashboard, onLogin }) {
  const [ticketNotice, setTicketNotice] = useState(null);
  const [ticketError, setTicketError] = useState('');
  const [selectedService, setSelectedService] = useState('all');
  const { data: servicesRaw, loading: servicesLoading, error: serviceError, refresh: refreshServices } = useRemote(api.servicii);
  const { data: queue, loading: queueLoading, error: queueError, refresh: refreshQueue } = useRemote(api.bonuri);
  const services = Array.isArray(servicesRaw) ? servicesRaw : servicesRaw?.servicii || [];
  const activeServices = services.filter(isServiceActive);
  const selectedServiceInfo = activeServices.find((service) => String(service.id) === selectedService);
  const isSelectedService = (ticket) => selectedService === 'all' ||
    String(ticket.serviciu_id) === selectedService;
  const filteredCurrent = (queue?.in_desfasurare || []).filter(isSelectedService);
  const filteredWaiting = (queue?.in_asteptare || []).filter(isSelectedService);

  useEffect(() => {
    if (selectedService !== 'all' &&
        !activeServices.some((service) => String(service.id) === selectedService)) {
      setSelectedService('all');
    }
  }, [servicesRaw, selectedService]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      refreshServices(true);
      refreshQueue(true);
    }, 3000);
    return () => window.clearInterval(timer);
  }, [refreshServices, refreshQueue]);

  async function getTicket(service) {
    setTicketError('');
    setTicketNotice(null);
    try {
      const result = await api.createBon(service.id);
      setTicketNotice({ ticket: result?.bon || result, service: service.nume });
      refreshQueue(true);
    } catch (error) {
      setTicketError(error.message);
      refreshServices(true);
    }
  }

  return (
    <div className="public-shell">
      <header className="public-header">
        <Brand />
        <div className="public-header-right"><span className="live-indicator"><i /> Serviciu actualizat live</span>{user ? <button className="login-link" onClick={onDashboard}>Panou personal <Icon name="arrow" size={17} /></button> : <button className="login-link" onClick={onLogin}>Acces personal <Icon name="arrow" size={17} /></button>}</div>
      </header>
      <main className="public-main">
        <Notice onClose={() => onAuthError('')}>{authError}</Notice>
        <section className="public-hero">
          <div className="public-hero-heading">
            <div>
              <span className="eyebrow">ACTUALIZARE AUTOMATĂ · LA FIECARE 3 SECUNDE</span>
              <h1>Afișaj coadă</h1>
              <p>Urmărește bonurile chemate și ghișeele alocate.</p>
            </div>
            <span className="live-indicator"><i /> LIVE</span>
          </div>
          <ServiceQueueFilter
            services={activeServices}
            selectedService={selectedService}
            onSelect={setSelectedService}
          />
          <QueueNowServing
            current={filteredCurrent}
            selectedService={selectedServiceInfo}
            loading={queueLoading}
            error={queueError}
          />
        </section>
        <div className="public-content-grid">
          <section className="public-panel">
            <div className="section-heading"><div><span className="eyebrow">EMITERE BON</span><h2>Ia un bon</h2><p>Selectează serviciul pentru care dorești să intri la rând.</p></div><span className="service-count">{activeServices.length} servicii disponibile</span></div>
            <Notice type="success" onClose={() => setTicketNotice(null)}>{ticketNotice && <TicketConfirmation notice={ticketNotice} />}</Notice>
            <Notice onClose={() => setTicketError('')}>{ticketError || serviceError}</Notice>
            {servicesLoading && !servicesRaw ? <Spinner label="Se încarcă serviciile..." /> : activeServices.length ? <div className="service-grid">{activeServices.map((service, index) => <ServiceCard key={service.id} service={service} index={index} onClick={() => getTicket(service)} />)}</div> : <EmptyState title="Momentan nu sunt servicii disponibile" description="Te rugăm să revii puțin mai târziu." />}
            <div className="reassurance"><Icon name="check" size={18} /> Bonul este gratuit și nu te obligă la nimic.</div>
          </section>
          <QueueWaiting
            waiting={filteredWaiting}
            loading={queueLoading}
          />
        </div>
      </main>
      <footer className="public-footer"><Brand compact /><span>Servicii publice, gândite pentru oameni.</span><span>© {new Date().getFullYear()} · Toate drepturile rezervate</span></footer>
    </div>
  );
}

function TicketConfirmation({ notice }) {
  const ticket = notice.ticket || {};
  const number = ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`;
  const createdAt = ticket.created_at ? new Date(ticket.created_at).toLocaleTimeString('ro-RO', { hour: '2-digit', minute: '2-digit' }) : '—';
  return <div className="confirmation"><div className="confirmation-icon"><Icon name="check" size={19} /></div><div><strong>Bonul tău este pregătit: {number}</strong><span>{notice.service} · emis la {createdAt} · {Number(ticket.people_ahead || 0)} persoane înaintea ta. Păstrează numărul și urmărește afișajul.</span></div></div>;
}

function ServiceCard({ service, index, onClick }) {
  const symbols = ['◈', '⌂', '▤', '◇', '◎', '⌘'];
  const isOpen = isServiceOpen(service);
  return <button className={`service-card${isOpen ? '' : ' service-card-closed'}`} onClick={onClick} disabled={!isOpen}>
    <span className={`service-icon service-icon-${index % 6}`}>{symbols[index % symbols.length]}</span>
    <span className="service-card-copy">
      <strong>{service.nume}</strong>
      <small>{service.descriere || 'Primește bonul și urmărește rândul tău.'}</small>
      {isOpen
        ? <span className="service-card-action">Ia un bon <Icon name="arrow" size={16} /></span>
        : <span className="service-card-status">Ghișeu închis — nu se eliberează bonuri</span>}
    </span>
    {isOpen && <Icon name="chevron" size={18} />}
  </button>;
}

function ServiceQueueFilter({ services, selectedService, onSelect }) {
  return <div className="service-queue-filter" aria-label="Filtrează coada după serviciu">
    <button
      type="button"
      className={`service-filter-pill${selectedService === 'all' ? ' selected' : ''}`}
      aria-pressed={selectedService === 'all'}
      onClick={() => onSelect('all')}
    >
      Toate serviciile
    </button>
    {services.map((service) => (
      <ServiceFilterButton
        key={service.id}
        service={service}
        selected={selectedService === String(service.id)}
        onSelect={() => onSelect(String(service.id))}
      />
    ))}
  </div>;
}

function ServiceFilterButton({ service, selected, onSelect }) {
  const isOpen = isServiceOpen(service);
  const closedNames = closedCounterNames(service);
  const statusLabel = !isOpen
    ? closedNames.length ? `Ghișeu închis · ${closedNames.join(', ')}` : 'Fără ghișeu deschis'
    : closedNames.length ? `Închise: ${closedNames.join(', ')}` : '';
  return <button
    type="button"
    className={`service-filter-pill${selected ? ' selected' : ''}${isOpen ? '' : ' service-filter-pill-closed'}`}
    aria-pressed={selected}
    onClick={onSelect}
  >
    <span>{service.nume}</span>
    {statusLabel && <span className="service-filter-status">{statusLabel}</span>}
  </button>;
}

function QueueNowServing({ current, selectedService, loading, error }) {
  const serviceClosed = selectedService && !isServiceOpen(selectedService);
  return <section className="queue-column current-column">
    <div className="queue-column-head">
      <span className="queue-number-icon"><Icon name="monitor" /></span>
      <div><h2>Se servește acum</h2><span>{current.length} {current.length === 1 ? 'bon' : 'bonuri'}</span></div>
    </div>
    {error && <Notice>{error}</Notice>}
    {serviceClosed && <div className="closed-counter-notice" role="status">
      <strong>Ghișeu închis</strong>
      <span>{closedCounterNames(selectedService).join(', ') || 'Nu există un ghișeu deschis pentru acest serviciu.'}</span>
    </div>}
    {loading ? <Spinner label="Se actualizează coada..." /> : current.length
      ? current.map((ticket) => <QueueTicket key={ticket.id} ticket={ticket} current />)
      : serviceClosed
        ? <EmptyState title="Ghișeu închis" description="Momentan nu se pot chema bonuri pentru acest serviciu." />
        : <EmptyState title="Se pregătește următorul bon" description="Vă mulțumim pentru răbdare." />}
  </section>;
}

function QueueWaiting({ waiting, loading }) {
  return <section className="queue-column waiting-column">
    <div className="queue-column-head">
      <span className="queue-number-icon"><Icon name="clock" /></span>
      <div><h2>Urmează la rând</h2><span>{waiting.length} {waiting.length === 1 ? 'bon' : 'bonuri'}</span></div>
    </div>
    {loading ? <Spinner label="Se actualizează coada..." /> : waiting.length
      ? waiting.map((ticket) => <QueueTicket key={ticket.id} ticket={ticket} />)
      : <EmptyState title="Nu este nimeni la coadă" description="Poți lua un bon când ești pregătit." />}
  </section>;
}

function QueueTicket({ ticket, current }) {
  const number = ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`;
  return <div className={`queue-ticket${current ? ' queue-ticket-current' : ''}${current && ticket.ghiseu_status === 'inchis' ? ' queue-ticket-counter-closed' : ''}`}>
    <strong>{number}</strong>
    <span>{ticket.serviciu_nume || ticket.serviciu?.nume || ticket.nume_serviciu || 'Serviciu'}</span>
    {current && <span className="queue-counter">{ticket.numar_ghiseu || ticket.ghiseu_numar || '—'}</span>}
    {current && ticket.ghiseu_status === 'inchis' && <span className="queue-counter-closed-label">Ghișeu închis</span>}
  </div>;
}

function Login({ onLogin, error, onBack }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    await onLogin(username.trim(), password);
    setBusy(false);
  }
  return <main className="login-page"><button className="back-link" onClick={onBack}><Icon name="arrow" size={17} /> Înapoi la pagina publică</button><section className="login-card"><Brand /><span className="eyebrow">BINE AI VENIT</span><h1>Autentificare</h1><p>Intră în contul de operator sau administrator.</p><Notice>{error}</Notice><form onSubmit={submit}><Field label="Nume de utilizator"><input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="ex. operator01" minLength={3} maxLength={50} required /></Field><Field label="Parolă"><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Introdu parola" minLength={6} maxLength={200} required /></Field><Button type="submit" className="full-button" disabled={busy}>{busy ? 'Se verifică...' : 'Autentificare'} {!busy && <Icon name="arrow" size={18} />}</Button></form><div className="login-note"><Icon name="settings" size={16} /> Acces securizat pentru personalul instituției</div></section><span className="login-footer">© {new Date().getFullYear()} Rândul tău · Sistem de gestionare a cozilor</span></main>;
}

function Dashboard({ user, onLogout, authError, onAuthError, onPublicView }) {
  const [page, setPage] = useState(user.rol === 'admin' ? 'overview' : 'operator');
  const isOperator = user?.rol === 'operator';
  const isAdmin = user.rol === 'admin' || user.rol === 'administrator';
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const nav = isAdmin ? [
    { id: 'overview', label: 'Prezentare generală', icon: 'monitor' },
    { id: 'servicii', label: 'Servicii', icon: 'settings' },
    { id: 'ghisee', label: 'Ghișee', icon: 'people' },
    { id: 'istoric', label: 'Istoric bonuri', icon: 'ticket' },
  ] : [{ id: 'operator', label: 'Panou operator', icon: 'monitor' }];
  const roleLabel = isAdmin ? 'Admin' : 'Operator';
  return <div className={`dashboard-shell${isOperator ? ' operator-shell' : ''}`}>
    <header className="dashboard-topbar">
      {!isOperator && <button className="mobile-menu" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Deschide meniul">☰</button>}
      <Brand />
      <div className="operator-topbar-right">
        <div className="operator-header-identity">
          <span className="topbar-avatar">{(user.username || 'U').slice(0, 1).toUpperCase()}</span>
          <div>
            <strong>{user.username}</strong>
            {isOperator && <small>{user.ghiseu?.numar_ghiseu || 'Operator'}</small>}
          </div>
          <span className="role-badge" title={isAdmin ? 'Administrator' : 'Operator'}>{roleLabel}</span>
        </div>
        <Button variant="secondary" className="operator-logout" onClick={onLogout}>
          <Icon name="logout" size={17} /> Deconectare
        </Button>
      </div>
    </header>
    <div className="dashboard-workspace">
      {!isOperator && <aside className={`sidebar${sidebarOpen ? ' sidebar-open' : ''}`}>
        <div className="sidebar-label">MENIU PRINCIPAL</div>
        <nav>{nav.map((item) => <button key={item.id} className={`nav-item${page === item.id ? ' selected' : ''}`} onClick={() => { setPage(item.id); setSidebarOpen(false); }}><Icon name={item.icon} size={19} />{item.label}{page === item.id && <Icon name="chevron" size={16} />}</button>)}</nav>
        <div className="sidebar-label public-nav-label">ZONĂ PUBLICĂ</div>
        <nav>
          <button className="nav-item" onClick={() => onPublicView('/kiosk')}><Icon name="ticket" size={19} />Kiosk emitere bonuri</button>
          <button className="nav-item" onClick={() => onPublicView('/afisaj')}><Icon name="monitor" size={19} />Afișaj coadă</button>
        </nav>
      </aside>}
      <div className="dashboard-main">
        <main className="dashboard-content"><Notice onClose={() => onAuthError('')}>{authError}</Notice>{page === 'operator' && <OperatorDashboard user={user} />} {page === 'overview' && <AdminOverview setPage={setPage} />} {page === 'servicii' && <ServicesAdmin />} {page === 'ghisee' && <CountersAdmin />} {page === 'istoric' && <HistoryAdmin />}</main>
      </div>
    </div>
  </div>;
}

function PageTitle({ eyebrow, title, description, action }) {
  return <div className="page-title"><div><span className="eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>{action}</div>;
}

function OperatorDashboard({ user }) {
  const { data: queue, loading, error, refresh } = useRemote(api.bonuri);
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [counterStatus, setCounterStatus] = useState(user.ghiseu?.status || 'inchis');
  const waiting = (queue?.in_asteptare || []).filter((ticket) =>
    Number(ticket.serviciu_id) === Number(user.ghiseu?.serviciu_id)
  );
  const current = queue?.in_desfasurare || [];
  const ownCurrent = current.filter((ticket) => !user.ghiseu_id || ticket.ghiseu_id === user.ghiseu_id);
  useEffect(() => { const timer = setInterval(() => refresh(true), 3000); return () => clearInterval(timer); }, [refresh]);

  async function act(action) {
    setActionError('');
    setBusy(true);
    try { await action(); await refresh(true); } catch (err) { setActionError(err.message); }
    finally { setBusy(false); }
  }
  async function toggleCounter() {
    const nextStatus = counterStatus === 'deschis' ? 'inchis' : 'deschis';
    await act(async () => {
      await api.updateGhiseuStatus(user.ghiseu_id, nextStatus);
      setCounterStatus(nextStatus);
    });
  }
  return <>
    <PageTitle eyebrow="SPAȚIUL OPERATORULUI" title={`Bună, ${user.username}!`} description="Gestionează bonurile și cheamă următoarea persoană." action={<span className="sync-label"><Icon name="refresh" size={16} /> Se actualizează automat</span>} />
    <Notice onClose={() => setActionError('')}>{actionError || error}</Notice>
    <div className="operator-summary"><div className="summary-main"><span className="summary-label">GHIȘEUL TĂU</span><strong>{user.ghiseu?.numar_ghiseu || 'Ghișeu nealocat'}</strong><span>{user.ghiseu?.serviciu_nume || 'Așteptăm alocarea unui ghișeu'}</span><span className={`counter-open${counterStatus === 'inchis' ? ' counter-closed' : ''}`}><i /> {prettyStatus(counterStatus)}</span><button className="counter-toggle" disabled={busy || !user.ghiseu_id} onClick={toggleCounter}>{counterStatus === 'deschis' ? 'Închide ghișeul' : 'Deschide ghișeul'}</button></div><div className="summary-stat"><span className="summary-icon"><Icon name="people" /></span><span className="stat-label">Persoane în așteptare</span><strong>{waiting.length}</strong><small>în coada acestui serviciu</small></div><div className="summary-stat"><span className="summary-icon summary-icon-purple"><Icon name="ticket" /></span><span className="stat-label">În desfășurare</span><strong>{ownCurrent.length}</strong><small>bonuri active la ghișeul tău</small></div></div>
    <div className="operator-workspace"><section className="current-work panel"><div className="panel-title"><div><span className="eyebrow">ACUM LA GHIȘEU</span><h2>Bon în desfășurare</h2></div><span className="live-indicator"><i /> LIVE</span></div>{loading && !queue ? <Spinner /> : ownCurrent.length ? ownCurrent.map((ticket) => <div className="active-ticket" key={ticket.id}><span>NUMĂR DE ORDINE</span><strong>{ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`}</strong><small>{ticket.serviciu_nume || user.ghiseu?.serviciu_nume || 'Serviciu'}</small><div className="ticket-actions"><Button variant="secondary" disabled={busy} onClick={() => act(() => api.updateBonStatus(ticket.id, 'anulat'))}>Anulează bonul</Button><Button disabled={busy} onClick={() => act(() => api.updateBonStatus(ticket.id, 'finalizat'))}><Icon name="check" size={17} /> Finalizează</Button></div></div>) : <div className="no-active"><span className="empty-icon"><Icon name="ticket" size={24} /></span><h3>Niciun bon în desfășurare</h3><p>Cheamă următoarea persoană când ești pregătit.</p><Button disabled={busy || !waiting.length || counterStatus !== 'deschis'} onClick={() => act(api.callNext)}><Icon name="arrow" size={18} /> Cheamă următorul</Button></div>}</section>
    <section className="waiting-work panel"><div className="panel-title"><div><span className="eyebrow">COADA DE AȘTEPTARE</span><h2>Următorii la rând <span className="count-chip">{waiting.length}</span></h2></div><Button variant="secondary" className="call-next-button" disabled={busy || !waiting.length || counterStatus !== 'deschis'} onClick={() => act(api.callNext)}>Cheamă următorul <Icon name="arrow" size={17} /></Button></div>{waiting.length ? <div className="waiting-list">{waiting.slice(0, 7).map((ticket, index) => <div className="waiting-row" key={ticket.id}><span className={`wait-position${index === 0 ? ' first' : ''}`}>{String(index + 1).padStart(2, '0')}</span><div className="wait-info"><strong>{ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`}</strong><small>{ticket.serviciu_nume || ticket.serviciu?.nume || 'Serviciu'}</small></div><span className="wait-time"><Icon name="clock" size={15} /> ~{(index + 1) * 4} min</span></div>)}</div> : <EmptyState title="Coada este liberă" description="Nu există bonuri în așteptare momentan." />}</section></div>
  </>;
}

function AdminOverview({ setPage }) {
  const queueData = useRemote(api.bonuri);
  const serviceData = useRemote(api.servicii);
  const counterData = useRemote(api.ghisee);
  const queue = queueData.data || {};
  const services = Array.isArray(serviceData.data) ? serviceData.data : serviceData.data?.servicii || [];
  const counters = Array.isArray(counterData.data) ? counterData.data : counterData.data?.ghisee || [];
  const waiting = queue.in_asteptare || [];
  const current = queue.in_desfasurare || [];
  const refreshAll = () => { queueData.refresh(true); serviceData.refresh(true); counterData.refresh(true); };
  useEffect(() => { const timer = setInterval(refreshAll, 3000); return () => clearInterval(timer); }, [queueData.refresh, serviceData.refresh, counterData.refresh]);
  return <>
    <PageTitle eyebrow="PREZENTARE GENERALĂ" title="Bună ziua!" description="Iată ce se întâmplă în instituția ta, chiar acum." action={<span className="sync-label"><Icon name="refresh" size={16} /> Date actualizate live</span>} />
    <div className="stats-grid"><StatCard icon="ticket" label="Bonuri în așteptare" value={waiting.length} tone="blue" detail="persoane la coadă" /><StatCard icon="monitor" label="Bonuri în desfășurare" value={current.length} tone="purple" detail="persoane servite acum" /><StatCard icon="settings" label="Servicii active" value={services.filter(isServiceActive).length} tone="green" detail={`din ${services.length} servicii`} /><StatCard icon="people" label="Ghișee deschise" value={counters.filter((counter) => counter.status === 'deschis').length} tone="orange" detail={`din ${counters.length} ghișee`} /></div>
    <div className="overview-grid">    <section className="panel"><div className="panel-title"><div><span className="eyebrow">ACUM</span><h2>Activitate în desfășurare</h2></div><button className="table-link" onClick={() => setPage('istoric')}>Vezi istoricul <Icon name="arrow" size={16} /></button></div>{current.length ? <div className="data-table-wrap"><table><thead><tr><th>NUMĂR BON</th><th>SERVICIU</th><th>GHIȘEU</th><th>STATUS</th></tr></thead><tbody>{current.slice(0, 5).map((ticket) => <tr key={ticket.id}><td className="strong-cell">{ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`}</td><td>{ticket.serviciu_nume || '—'}</td><td>{ticket.numar_ghiseu || ticket.ghiseu_numar || '—'}</td><td><StatusPill status={ticket.status || 'in_desfasurare'} /></td></tr>)}</tbody></table></div> : <EmptyState title="Nicio activitate deocamdată" description="Bonurile active vor apărea aici." />}</section>
      <section className="panel quick-actions"><div className="panel-title"><div><span className="eyebrow">SCURTĂTURI</span><h2>Administrare rapidă</h2></div></div><button onClick={() => setPage('servicii')}><span className="quick-icon"><Icon name="settings" /></span><span><strong>Gestionează serviciile</strong><small>Adaugă sau modifică serviciile</small></span><Icon name="chevron" size={18} /></button><button onClick={() => setPage('ghisee')}><span className="quick-icon quick-icon-purple"><Icon name="people" /></span><span><strong>Gestionează ghișeele</strong><small>Configurează ghișeele și statusul lor</small></span><Icon name="chevron" size={18} /></button><button onClick={() => setPage('istoric')}><span className="quick-icon quick-icon-orange"><Icon name="ticket" /></span><span><strong>Istoric bonuri</strong><small>Vezi toate bonurile emise</small></span><Icon name="chevron" size={18} /></button></section></div>
  </>;
}

function StatCard({ icon, label, value, tone, detail }) {
  return <article className="stat-card"><span className={`stat-card-icon tone-${tone}`}><Icon name={icon} size={20} /></span><span className="stat-card-label">{label}</span><strong>{value}</strong><small>{detail}</small></article>;
}

function ServicesAdmin() {
  const { data: raw, loading, error, refresh } = useRemote(api.servicii);
  const services = Array.isArray(raw) ? raw : raw?.servicii || [];
  const [modal, setModal] = useState(null);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  async function save(data) {
    setBusy(true); setLocalError('');
    try {
      if (modal?.service) await api.updateServiciu(modal.service.id, data);
      else await api.createServiciu(data);
      setModal(null); setNotice(modal?.service ? 'Serviciul a fost actualizat.' : 'Serviciul a fost adăugat.');
      await refresh(true);
    } catch (err) { setLocalError(err.message); }
    finally { setBusy(false); }
  }
  async function remove(service) {
    if (!window.confirm(`Sigur dorești să ștergi serviciul „${service.nume}”?`)) return;
    try { await api.deleteServiciu(service.id); setNotice('Serviciul a fost șters.'); refresh(true); }
    catch (err) { setLocalError(err.message); }
  }
  return <>
    <PageTitle eyebrow="CONFIGURARE" title="Servicii" description="Administrează serviciile disponibile pentru cetățeni." action={<Button onClick={() => { setModal({}); setLocalError(''); }}><Icon name="plus" size={18} /> Adaugă serviciu</Button>} />
    <Notice type="success" onClose={() => setNotice('')}>{notice}</Notice><Notice onClose={() => setLocalError('')}>{localError || error}</Notice>
    <section className="panel management-panel"><div className="panel-title"><div><h2>Toate serviciile <span className="count-chip">{services.length}</span></h2><p>Serviciile active sunt vizibile pe pagina publică.</p></div></div>{loading && !raw ? <Spinner /> : services.length ? <div className="data-table-wrap"><table><thead><tr><th>SERVICIU</th><th>PREFIX BON</th><th>DESCRIERE</th><th>STATUS</th><th className="actions-heading">ACȚIUNI</th></tr></thead><tbody>{services.map((service) => <tr key={service.id}><td className="strong-cell">{service.nume}</td><td><span className="prefix-tag">{service.prefix || '—'}</span></td><td className="description-cell">{service.descriere || '—'}</td><td><span className={`status-pill ${isServiceActive(service) ? 'status-activ' : 'status-inchis'}`}>{isServiceActive(service) ? 'Activ' : 'Inactiv'}</span></td><td><div className="row-actions"><button title="Editează" aria-label={`Editează ${service.nume}`} onClick={() => { setModal({ service }); setLocalError(''); }}><Icon name="edit" size={17} /></button><button title="Șterge" aria-label={`Șterge ${service.nume}`} onClick={() => remove(service)}><Icon name="trash" size={17} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="Nu există servicii" description="Adaugă primul serviciu pentru a-l face disponibil publicului." />}</section>
    {modal && <ServiceForm service={modal.service} busy={busy} error={localError} onClose={() => setModal(null)} onSave={save} />}
  </>;
}

function ServiceForm({ service, busy, error, onClose, onSave }) {
  const [form, setForm] = useState({ nume: service?.nume || '', prefix: service?.prefix || '', descriere: service?.descriere || '', activ: service ? isServiceActive(service) : true });
  function update(key, value) { setForm((current) => ({ ...current, [key]: value })); }
  return <Modal title={service ? 'Editează serviciul' : 'Adaugă un serviciu'} onClose={onClose}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSave(form); }}><Notice>{error}</Notice><Field label="Denumirea serviciului"><input value={form.nume} onChange={(event) => update('nume', event.target.value)} placeholder="ex. Evidența populației" maxLength={100} required /></Field><Field label="Prefix bon"><input value={form.prefix} onChange={(event) => update('prefix', event.target.value.toUpperCase())} placeholder="ex. EP" required maxLength={3} pattern="[A-Z]{1,3}" title="Folosiți între 1 și 3 litere mari." /></Field><Field label="Descriere"><textarea value={form.descriere} onChange={(event) => update('descriere', event.target.value)} placeholder="Descriere scurtă pentru cetățeni" rows="3" /></Field><label className="checkbox-field"><input type="checkbox" checked={form.activ} onChange={(event) => update('activ', event.target.checked)} /><span>Serviciu activ și vizibil publicului</span></label><div className="modal-actions"><Button variant="secondary" type="button" onClick={onClose}>Anulează</Button><Button type="submit" disabled={busy}>{busy ? 'Se salvează...' : 'Salvează serviciul'}</Button></div></form></Modal>;
}

function CountersAdmin() {
  const { data: countersRaw, loading, error, refresh } = useRemote(api.ghisee);
  const { data: servicesRaw } = useRemote(api.servicii);
  const counters = Array.isArray(countersRaw) ? countersRaw : countersRaw?.ghisee || [];
  const services = Array.isArray(servicesRaw) ? servicesRaw : servicesRaw?.servicii || [];
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');
  const [notice, setNotice] = useState('');
  async function save(data) {
    setBusy(true); setLocalError('');
    try {
      if (modal?.counter) await api.updateGhiseu(modal.counter.id, data);
      else await api.createGhiseu(data);
      setModal(null); setNotice(modal?.counter ? 'Ghișeul a fost actualizat.' : 'Ghișeul a fost adăugat.');
      await refresh(true);
    } catch (err) { setLocalError(err.message); }
    finally { setBusy(false); }
  }
  async function toggle(counter) {
    const status = counter.status === 'deschis' ? 'inchis' : 'deschis';
    try { await api.updateGhiseuStatus(counter.id, status); setNotice(`Ghișeul ${counter.numar_ghiseu} este ${status === 'deschis' ? 'deschis' : 'închis'}.`); refresh(true); }
    catch (err) { setLocalError(err.message); }
  }
  async function remove(counter) {
    if (!window.confirm(`Sigur dorești să ștergi ghișeul ${counter.numar_ghiseu}?`)) return;
    try { await api.deleteGhiseu(counter.id); setNotice('Ghișeul a fost șters.'); refresh(true); }
    catch (err) { setLocalError(err.message); }
  }
  return <>
    <PageTitle eyebrow="CONFIGURARE" title="Ghișee" description="Configurează ghișeele, serviciile alocate și disponibilitatea." action={<Button onClick={() => { setModal({}); setLocalError(''); }}><Icon name="plus" size={18} /> Adaugă ghișeu</Button>} />
    <Notice type="success" onClose={() => setNotice('')}>{notice}</Notice><Notice onClose={() => setLocalError('')}>{localError || error}</Notice>
    <section className="panel management-panel"><div className="panel-title"><div><h2>Toate ghișeele <span className="count-chip">{counters.length}</span></h2><p>Schimbările de status sunt vizibile imediat operatorilor.</p></div></div>{loading && !countersRaw ? <Spinner /> : counters.length ? <div className="data-table-wrap"><table><thead><tr><th>GHIȘEU</th><th>SERVICIU ALOCAT</th><th>STATUS</th><th className="actions-heading">ACȚIUNI</th></tr></thead><tbody>{counters.map((counter) => <tr key={counter.id}><td className="strong-cell">{counter.numar_ghiseu}</td><td>{counter.serviciu_nume || counter.serviciu?.nume || services.find((s) => String(s.id) === String(counter.serviciu_id))?.nume || '—'}</td><td><StatusPill status={counter.status} /></td><td><div className="row-actions"><button className="toggle-action" onClick={() => toggle(counter)}>{counter.status === 'deschis' ? 'Închide' : 'Deschide'}</button><button title="Editează" aria-label={`Editează ghișeul ${counter.numar_ghiseu}`} onClick={() => { setModal({ counter }); setLocalError(''); }}><Icon name="edit" size={17} /></button><button title="Șterge" aria-label={`Șterge ghișeul ${counter.numar_ghiseu}`} onClick={() => remove(counter)}><Icon name="trash" size={17} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="Nu există ghișee" description="Adaugă primul ghișeu și alocă-i un serviciu." />}</section>
    {modal && <CounterForm counter={modal.counter} services={services} busy={busy} error={localError} onClose={() => setModal(null)} onSave={save} />}
  </>;
}

function CounterForm({ counter, services, busy, error, onClose, onSave }) {
  const [form, setForm] = useState({ numar_ghiseu: counter?.numar_ghiseu || '', serviciu_id: counter?.serviciu_id || '', status: counter?.status || 'deschis' });
  return <Modal title={counter ? 'Editează ghișeul' : 'Adaugă ghișeu'} onClose={onClose}><form className="modal-form" onSubmit={(event) => { event.preventDefault(); onSave({ ...form, serviciu_id: Number(form.serviciu_id) }); }}><Notice>{error}</Notice><Field label="Denumirea ghișeului"><input value={form.numar_ghiseu} onChange={(event) => setForm({ ...form, numar_ghiseu: event.target.value })} placeholder="ex. Ghișeul 1" maxLength={20} required /></Field><Field label="Serviciu alocat"><select value={form.serviciu_id} onChange={(event) => setForm({ ...form, serviciu_id: event.target.value })} required><option value="">Selectează un serviciu</option>{services.map((service) => <option key={service.id} value={service.id}>{service.nume}</option>)}</select></Field><Field label="Status"><select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="deschis">Deschis</option><option value="inchis">Închis</option></select></Field><div className="modal-actions"><Button variant="secondary" type="button" onClick={onClose}>Anulează</Button><Button type="submit" disabled={busy || !services.length}>{busy ? 'Se salvează...' : 'Salvează ghișeul'}</Button></div>{!services.length && <small className="form-hint">Adaugă mai întâi cel puțin un serviciu.</small>}</form></Modal>;
}

function HistoryAdmin() {
  const [filters, setFilters] = useState({ status: '', serviciu_id: '' });
  const [query, setQuery] = useState({ status: '', serviciu_id: '' });
  const [raw, setRaw] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [servicesRaw, setServicesRaw] = useState([]);
  const [notice, setNotice] = useState('');
  const services = Array.isArray(servicesRaw) ? servicesRaw : servicesRaw?.servicii || [];
  const rows = Array.isArray(raw) ? raw : raw?.istoric || raw?.bonuri || raw?.rows || [];
  const load = useCallback(async (nextQuery = query) => {
    setLoading(true); setError('');
    try { const [history, serviceResponse] = await Promise.all([api.history(nextQuery), api.servicii()]); setRaw(history); setServicesRaw(serviceResponse); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }, [query]);
  useEffect(() => { load(query); }, [load, query]);
  async function remove(ticket) {
    const number = ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`;
    if (!window.confirm(`Sigur dorești să ștergi bonul ${number}?`)) return;
    try { await api.deleteBon(ticket.id); setNotice('Bonul a fost șters.'); load(query); }
    catch (err) { setError(err.message); }
  }
  function applyFilters(event) { event.preventDefault(); setQuery({ ...filters }); }
  return <>
    <PageTitle eyebrow="RAPOARTE" title="Istoric bonuri" description="Consultă bonurile emise și filtrează după status sau serviciu." />
    <Notice type="success" onClose={() => setNotice('')}>{notice}</Notice><Notice onClose={() => setError('')}>{error}</Notice>
    <section className="panel history-panel"><form className="filter-bar" onSubmit={applyFilters}><Field label="Status"><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">Toate statusurile</option><option value="in_asteptare">În așteptare</option><option value="in_desfasurare">În desfășurare</option><option value="finalizat">Finalizat</option><option value="anulat">Anulat</option></select></Field><Field label="Serviciu"><select value={filters.serviciu_id} onChange={(event) => setFilters({ ...filters, serviciu_id: event.target.value })}><option value="">Toate serviciile</option>{services.map((service) => <option key={service.id} value={service.id}>{service.nume}</option>)}</select></Field><Button type="submit"><Icon name="settings" size={16} /> Aplică filtrele</Button></form><div className="panel-title history-title"><div><h2>Bonuri <span className="count-chip">{rows.length}</span></h2></div><button className="refresh-button" onClick={() => load(query)} aria-label="Reîmprospătează"><Icon name="refresh" size={18} /></button></div>{loading ? <Spinner /> : rows.length ? <div className="data-table-wrap"><table><thead><tr><th>NUMĂR BON</th><th>SERVICIU</th><th>DATA / ORA</th><th>STATUS</th><th className="actions-heading">ACȚIUNI</th></tr></thead><tbody>{rows.map((ticket) => <tr key={ticket.id}><td className="strong-cell">{ticket.cod_bon || ticket.numar_bon || ticket.numar || ticket.cod || `#${ticket.id}`}</td><td>{ticket.serviciu_nume || ticket.serviciu?.nume || '—'}</td><td>{ticket.created_at ? new Date(ticket.created_at).toLocaleString('ro-RO') : ticket.data_crearii ? new Date(ticket.data_crearii).toLocaleString('ro-RO') : '—'}</td><td><StatusPill status={ticket.status} /></td><td><div className="row-actions"><button title="Șterge bonul" aria-label="Șterge bonul" onClick={() => remove(ticket)}><Icon name="trash" size={17} /></button></div></td></tr>)}</tbody></table></div> : <EmptyState title="Nu au fost găsite bonuri" description="Încearcă alte filtre sau revino mai târziu." />}</section>
  </>;
}

export default App;
