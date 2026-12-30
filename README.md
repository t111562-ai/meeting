# محضر | Mahdar

Meetings from invitation to archive, in Arabic and English.

```
npm install
npm run dev
```

Then open http://localhost:3000. All sample names are invented.

## Database and accounts

Meetings and accounts are kept in Supabase. The tables and access rules are in `supabase/migrations`.

1. Copy `.env.example` to `.env.local` and add the project URL and its publishable key.
2. In Supabase, open Authentication > Sign In / Providers > Email and turn off "Confirm email".
3. Create the first account. It becomes the admin, and approves every account after it.

When publishing, add the same two settings on the host, then deploy. No secret key is needed.
