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

## Who may do what

- Every approved account can read all meetings.
- An admin, the person who created a meeting, its chair and its secretary can change it.
- In "My account", an admin links each account to a participant. That person then replies, signs, uploads their documents and updates their recommendations from their own account.
- Archived minutes are locked. Reopening them needs a written reason, and the history keeps it.

Files are kept in a private Supabase Storage bucket: PDF, images and Office files, up to 20 MB each.

## Checks

```
npm run check
```

This checks types and code style, then runs the tests. The tests build a temporary database from the migrations, so they never touch the real one.
