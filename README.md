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

## Forgotten passwords

"Forgotten your password?" on the sign-in page emails a link. For it to work, in Supabase:

1. Open Authentication > URL Configuration and add `https://your-site/reset` and `http://localhost:3000/reset` to the redirect URLs.
2. Open Authentication > Emails and connect an SMTP mail service. The built-in sender is only for trying things out.

The link must be opened in the browser that asked for it.

## Profile photos

Each person can add a photo on the profile page. The browser cuts it to a small square JPG before sending it. It is kept in the private `avatars` bucket, and only its owner and the site admins can see it. It is removed with the account.

## Who may do what

- Every approved account can read all meetings, except private ones.
- An admin, the person who created a meeting, its chair and its secretary can change it.
- In "My account", an admin links each account to a participant. That person then replies, signs, uploads their documents and updates their recommendations from their own account.
- A private meeting is seen only by its creator and its participants, and run by its creator, chair and secretary. Admins are no exception, but an admin decides which account belongs to which participant. Others see only that the room is taken.
- Archived minutes are locked. Reopening them needs a written reason, and the history keeps it.

Files are kept in a private Supabase Storage bucket: PDF, images and Office files, up to 20 MB each.

## Quorum, votes and comments

- Each meeting has a rule for its quorum: more than half of the members, two thirds, or none. Guests are not counted.
- A recommendation or proposal can be put to a vote. Members who are present vote from their own account, or the organiser records a show of hands. Votes are by name.
- Changing the words or cancelling the vote removes the votes. A new vote clears the signatures on the minutes.
- Participants comment on the draft minutes. Every comment is answered before the minutes are archived.

## Checks

```
npm run check
```

This checks types and code style, then runs the tests. The tests build a temporary database from the migrations, so they never touch the real one. GitHub runs the same checks on every push.
