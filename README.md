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

When publishing, add the same two settings on the host, then deploy. No Supabase secret key is needed. The assistant's AI key is optional (see Assistant).

## Forgotten passwords

"Forgotten your password?" on the sign-in page emails a link. For it to work, in Supabase:

1. Open Authentication > URL Configuration and add `https://your-site/reset` and `http://localhost:3000/reset` to the redirect URLs.
2. Open Authentication > Emails and connect an SMTP mail service. The built-in sender is only for trying things out.

The link must be opened in the browser that asked for it.

## Profile photos

Each person can add a photo on the profile page. The browser cuts it to a small square JPG before sending it. It is kept in the private `avatars` bucket, and only its owner and the site admins can see it. It is removed with the account.

## Who may do what

An admin chooses a role for each account in "My account", and links the account to a name in the meetings.

- **Employee**: sees only the meetings they are named in. Replies to the invitation (attend, decline, ask to postpone), signs, approves the minutes or asks for changes, comments, uploads their documents and updates their recommendations.
- **Manager**: also creates meetings, and writes the details, minutes and recommendations of the meetings they created, chair or are secretary of.
- **Site admin**: runs every meeting that is not private, manages accounts, and agrees to remove signatures.

A private meeting is seen only by its creator and its participants, admins included. Others who create meetings see only that the room is taken.

## Approval and signatures

1. The manager writes the minutes and sends them for approval. The chair, the secretary and the members who were present are notified.
2. Each one signs from their own account, or asks for changes with a note. Someone without an account signs on the manager's device or on paper.
3. The first signature locks the minutes. Before it, any edit makes them a draft again.
4. The chair and the secretary must sign, everyone present must have signed for attendance, and every comment must be answered before archiving. Members' approvals are recorded but do not block it.

A saved signature is removed only when a site admin agrees to a written request. The history keeps the reason and the names.

## Notifications

The bell at the top shows invitations, changed times, cancellations, reminders, replies, approvals, requests for changes, assigned recommendations and signature requests. They reach people who have an account linked to their name. Tell the others by email or WhatsApp from the Invitations tab. Reminders are sent by hand from the same tab.

## Assistant

The round button at the bottom left answers questions about the person's own meetings. It can be dragged elsewhere. It only answers; it never changes anything.

- Without a key it looks the answer up in the meetings: next meeting, time, room, agenda, people, documents and recommendations.
- With `ANTHROPIC_API_KEY` set on the server, Claude answers in free conversation. Each question costs money, and sends the text of the meetings that person can see to Anthropic, without signatures or email addresses. Get approval before using it with real meetings. If the AI cannot be reached or declines, the site falls back to looking the answer up.

Files are kept in a private Supabase Storage bucket: PDF, images and Office files, up to 20 MB each.

## Quorum, votes and comments

- Each meeting has a rule for its quorum: more than half of the members, two thirds, or none. Guests are not counted.
- A recommendation or proposal can be put to a vote. Members who are present vote from their own account, or the organiser records a show of hands. Votes are by name.
- Changing the words or cancelling the vote removes the votes. Votes close when the minutes are signed.
- Participants comment on the minutes. Every comment is answered before the minutes are archived.

## Checks

```
npm run check
```

This checks types and code style, then runs the tests. The tests build a temporary database from the migrations, so they never touch the real one. GitHub runs the same checks on every push.
