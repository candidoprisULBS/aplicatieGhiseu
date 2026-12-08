# Sistem de bonuri de ordine

Aplicație full-stack pentru emiterea și gestionarea bonurilor la ghișee. Interfața este construită cu React și Vite, API-ul cu Node.js/Express (ES Modules), iar datele sunt stocate în MySQL. Pagina publică afișează simultan bonurile chemate, coada de așteptare și serviciile disponibile pentru emitere; filtrul de serviciu se aplică ambelor liste live. Rutele pentru interfața web sunt `/kiosk`, `/afisaj`, `/login`, `/operator` și `/admin`; zonele de operator și administrator cer sesiunea corespunzătoare. Actualizarea afișajului public și a panoului operatorului se face prin polling la 3 secunde; nu sunt folosite WebSockets sau ORM.

## Arhitectură

```text
frontend (React, http://localhost:5173)
          │ REST + cookie de sesiune
          ▼
backend (Express, http://localhost:3000/api)
          │ mysql2/promise
          ▼
MySQL (queue_management)
```

### Relațiile din baza de date

- `servicii` 1 — N `ghisee`: fiecare ghișeu deservește un singur serviciu.
- `servicii` 1 — N `bonuri`: fiecare bon este emis pentru un serviciu.
- `ghisee` 1 — N `bonuri`: ghișeul bonului este `NULL` cât timp așteaptă.
- `ghisee` 1 — N `utilizatori`: operatorul are ghișeul alocat; administratorul are `ghiseu_id = NULL`.

Cheile străine folosesc `ON UPDATE CASCADE`. Serviciile nu pot fi șterse dacă au ghișee sau bonuri asociate (`ON DELETE RESTRICT`); un ghișeu alocat unui operator nu poate fi șters (`ON DELETE RESTRICT`), iar bonurile păstrează istoricul dacă ghișeul lor este șters, prin setarea referinței la `NULL` (`ON DELETE SET NULL`). Toate tabelele folosesc InnoDB.

## Endpoint-uri REST

Toate răspunsurile de eroare au forma `{ "mesaj": "..." }`. Operațiile administrative și cele de operator necesită sesiune; cookie-ul este HTTP-only. Exemplele de payload sunt JSON.

| Metodă | Rută | Acces | Payload / efect |
|---|---|---|---|
| `POST` | `/api/auth/login` | Public | `{"username":"admin","password":"admin123"}` |
| `POST` | `/api/auth/logout` | Sesiune | Închide sesiunea curentă. |
| `GET` | `/api/auth/me` | Sesiune | Utilizatorul și, pentru operator, ghișeul/serviciul alocat. |
| `GET` | `/api/servicii` | Public | Servicii active; administratorul autentificat primește toate serviciile. |
| `POST` | `/api/servicii` | Admin | `{"nume":"Serviciu nou","prefix":"D","descriere":"Detalii","activ":true}` |
| `PUT` | `/api/servicii/:id` | Admin | Aceleași câmpuri ca la creare. |
| `DELETE` | `/api/servicii/:id` | Admin | Șterge serviciul dacă nu este referit; altfel `409`. |
| `GET` | `/api/ghisee` | Public | Ghișee cu numele serviciului asociat. |
| `POST` | `/api/ghisee` | Admin | `{"numar_ghiseu":"Ghișeul 4","serviciu_id":1,"status":"deschis"}` |
| `PUT` | `/api/ghisee/:id` | Admin | Aceleași câmpuri ca la creare. |
| `DELETE` | `/api/ghisee/:id` | Admin | Șterge ghișeul dacă nu este alocat unui operator; bonurile păstrează referință NULL. |
| `PATCH` | `/api/ghisee/:id/status` | Admin sau operatorul asociat | `{"status":"inchis"}` sau `{"status":"deschis"}` |
| `GET` | `/api/bonuri` | Public; istoricul pentru admin | Coada curentă. Adminul primește și `istoric`; opțional `?status=finalizat&serviciu_id=1`. |
| `POST` | `/api/bonuri` | Public | `{"serviciu_id":1}`; emite, de exemplu, `A-001` și întoarce `people_ahead`. |
| `PATCH` | `/api/bonuri/cheama-urmatorul` | Operator | Finalizează bonul curent și cheamă cel mai vechi bon al serviciului ghișeului. |
| `PATCH` | `/api/bonuri/:id/status` | Operator/Admin | `{"status":"finalizat"}` sau `{"status":"anulat"}`. Operatorul poate modifica doar bonul curent de la ghișeul propriu. |
| `DELETE` | `/api/bonuri/:id` | Admin | Șterge un bon din istoric. |

Rutele publice de coadă întorc `{"in_desfasurare":[...],"in_asteptare":[...]}`. Pentru un administrator, răspunsul include și lista `istoric` filtrată după parametrii de query, dacă sunt furnizați.

## Instalare și rulare locală

### Cerințe

- Node.js 20 sau mai nou și npm
- MySQL 8+

### 1. Inițializare bază de date

Deschideți Command Prompt (`cmd`) direct în directorul rădăcină al proiectului, acolo unde se află fișierul `database.sql`, apoi rulați una dintre comenzile de mai jos. Opțiunea A se folosește dacă `mysql` este configurat în variabila `PATH` a sistemului:

```cmd
mysql -u root -p --default-character-set=utf8mb4 < database.sql
```

Dacă `mysql` nu este configurat în `PATH`, folosiți calea completă către executabil:

```cmd
"C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe" -u root -p --default-character-set=utf8mb4 < database.sql
```

Adaptați folderul versiunii din cale, de exemplu `MySQL Server 8.0` sau `MySQL Server 8.4`, în funcție de instalarea locală. Dacă MySQL folosește un port diferit de cel implicit (`3306`), adăugați opțiunea `-P <port>` înainte de `-p`; de exemplu, pentru portul `3307`:

```cmd
mysql -u root -P 3307 -p --default-character-set=utf8mb4 < database.sql
```

Scriptul creează baza `queue_management`, cele patru tabele, serviciile, ghișeele și utilizatorii de test. Rulați-l într-o bază de date nouă/golită: tabelele sunt create cu `CREATE TABLE`, fără ștergerea datelor existente.

### 2. Configurare și pornire backend

```powershell
cd backend
Copy-Item .env.example .env
npm install
npm run dev
```

Completați `backend/.env` cu datele de conectare MySQL (`DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`) și setați o valoare secretă proprie pentru `SESSION_SECRET`. API-ul pornește implicit la `http://localhost:3000`; `PORT` poate schimba portul.

### 3. Pornire frontend

Într-un al doilea terminal:

```powershell
cd frontend
npm install
npm run dev
```

Deschideți adresa afișată de Vite (implicit `http://localhost:5173`). CORS și API-ul sunt configurate pentru această adresă.

## Conturi de test

| Rol | Utilizator | Parolă | Ghișeu |
|---|---|---|---|
| Admin | `admin` | `admin123` | — |
| Operator | `operator1` | `parola123` | Ghișeul 1 — Înmatriculări Auto |
| Operator | `operator2` | `parola123` | Ghișeul 2 — Taxe și Impozite |

## Note de implementare

- Sesiunile folosesc store-ul implicit `MemoryStore` oferit de `express-session`, potrivit pentru dezvoltare locală, nu pentru deployment cu mai multe instanțe.
- Pentru emiterea bonurilor, tranzacția blochează serviciul și ghișeele deschise, apoi calculează următorul număr zilnic; pentru un mediu cu trafic ridicat, secvențele pot fi mutate într-un tabel dedicat de contoare.
- Lista publică de servicii include starea fiecărui ghișeu și câmpul `este_deschis`; emiterea bonurilor este permisă doar dacă serviciul are cel puțin un ghișeu deschis.
- Validările de intrare sunt efectuate în backend înaintea operațiilor SQL, iar interogările folosesc parametri pentru valorile furnizate de client.
