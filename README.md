# Lorel Brand Brain

Interne App für Elly, Laura und Moritz: Übersicht, Plan (Kalender + Board), Analytics der vier Instagram-Accounts, Inspo-Board und Brand-Wissen.

## Aufbau

- **Frontend:** statische Seite (`index.html`), gehostet auf Vercel.
- **Datenbank + Login:** Supabase (`lorel-db.js` verbindet die App, Schema in `supabase/schema.sql`).
  - Alle Daten liegen in `public.docs` (Sammlung + id + JSON).
  - Zugang nur für E-Mails in `public.team`.
- **Bilder/Videos:** `b/<id>.jpg|mp4` (Post-Vorschaubilder, Inspo-Videos).
- `config.js` enthält nur die öffentliche Supabase-URL und den anon key (für den Browser gedacht).

## Regeln

- Keine Tokens, Passwörter oder Service-Keys ins Repo.
- Änderungen per Pull Request, Vercel deployt `main` automatisch.
