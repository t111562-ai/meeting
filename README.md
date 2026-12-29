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

## Publishing

There are no accounts. One shared code opens the site. Add these in the hosting settings, then deploy again:

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `SITE_CODE`: 10 characters or more. Changing it signs every device out.

The site stays closed until all three are set. With `npm run dev` the code is optional.
