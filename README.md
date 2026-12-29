# محضر | Mahdar

Meetings from invitation to archive, in Arabic and English.

```
npm install
npm run dev
```

Then open http://localhost:3000. All sample names are invented.

## Database

Meetings are kept in Supabase. The tables are in `supabase/migrations`.

1. Copy `.env.example` to `.env.local`.
2. Add the project URL and its secret key. Never commit this file or share the key.

There is no sign-in yet, so the database works only with `npm run dev` on this computer.
