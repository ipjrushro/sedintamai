# RUSH ROMANIA — Ședințe Poliție / DIICOT

Starter de platformă React + Vite + Supabase, pregătit pentru Cloudflare Pages.

## 1. GitHub
1. Creează un repository nou, de exemplu `rush-romania-academy`.
2. Descarcă arhiva și dezarhiveaz-o.
3. În repository apasă **Add file → Upload files** și încarcă toate fișierele din acest folder (nu folderul părinte).
4. Apasă **Commit changes**.

Dacă ai Git instalat, alternativ:
```bash
git init
git add .
git commit -m "Initial RUSH Academy platform"
git branch -M main
git remote add origin https://github.com/USERNAME/rush-romania-academy.git
git push -u origin main
```

## 2. Supabase
1. Intră pe https://supabase.com și creează un proiect nou.
2. Alege o parolă puternică pentru baza de date și salveaz-o.
3. Deschide **SQL Editor → New query**.
4. Copiază tot conținutul din `supabase-setup.sql`, apoi apasă **Run**.
5. Intră în **Authentication → Providers → Discord** și activează Discord.
6. În Discord Developer Portal creează o aplicație, apoi deschide OAuth2.
7. Copiază Client ID și Client Secret în providerul Discord din Supabase.
8. La Redirect URL din Discord adaugă URL-ul de callback afișat de Supabase la providerul Discord. De regulă este `https://PROJECT_REF.supabase.co/auth/v1/callback` — copiază exact valoarea afișată în proiectul tău.
9. În Supabase → **Authentication → URL Configuration**, setează Site URL la domeniul Cloudflare Pages (după ce îl creezi) și adaugă la Redirect URLs atât domeniul de producție, cât și `http://localhost:5173` pentru test local.
10. În **Project Settings → API** copiază Project URL și cheia `anon` / publishable. Nu folosi `service_role` în browser.

## 3. Cloudflare Pages
1. Intră pe https://dash.cloudflare.com → **Workers & Pages**.
2. Alege **Create application → Pages → Connect to Git**.
3. Conectează GitHub și selectează repository-ul `rush-romania-academy`.
4. Build command: `npm run build`.
5. Build output directory: `dist`.
6. Framework preset: **Vite** (dacă apare).
7. Înainte de deploy, deschide **Settings → Variables and Secrets** (sau configurează variabilele la pasul de creare) și adaugă:
   - `VITE_SUPABASE_URL` = Project URL din Supabase
   - `VITE_SUPABASE_ANON_KEY` = cheia anon / publishable din Supabase
8. Apasă **Save and Deploy**. Cloudflare îți va da un domeniu `*.pages.dev`.
9. Copiază domeniul în Supabase → Authentication → URL Configuration → Site URL și Redirect URLs.
10. În Discord Developer Portal, dacă folosești numai callback-ul Supabase, redirect-ul OAuth rămâne callback-ul afișat de Supabase. Nu îl înlocui cu pages.dev.

## 4. Test local (opțional)
1. Instalează Node.js LTS.
2. Copiază `.env.example` în `.env` și completează valorile Supabase.
3. Rulează:
```bash
npm install
npm run dev
```
4. Deschide adresa locală afișată, de regulă `http://localhost:5173`.

## Important despre rolurile Poliție / DIICOT
Autentificarea Discord este inclusă. În acest starter, departamentul este intenționat nealocat până configurăm verificarea rolurilor Discord. Nu este sigur să acordăm acces pe baza unui nume sau a unei valori trimise de browser. Pentru identificarea automată, următorul pas este un Supabase Edge Function care verifică apartenența la server și rolurile printr-un bot Discord, cu tokenul păstrat numai ca secret server-side. Va trebui să furnizezi Guild ID și Role ID pentru Poliție, DIICOT și conducere.

## Ce este inclus acum
- landing page responsive cu design dark navy / police blue / silver;
- autentificare Discord prin Supabase OAuth;
- dashboard inițial după autentificare;
- tabel `profiles` cu Row Level Security;
- pagini/zone de interfață pregătite vizual pentru ședințe, materiale, examene și participanți.

Zonele din dashboard sunt momentan interfață de bază; funcțiile de ședințe, fișiere, teste și roluri urmează să fie implementate în etapele următoare.
