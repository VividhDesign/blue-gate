# Blue Gate

Directions for the part the map gets wrong. Maps bring people to your street. Blue Gate brings them to your door, one photo at a time, and shows you where they get lost.

Live app: https://blue-gate.amplify.app (there is a sample walk that needs no account)

- **The owner** walks the way once and takes a photo at each place where someone could go wrong. Each photo gets a few words and one turn.
- **The visitor** opens a link. There is no app and no account: one photo, one arrow, "I see it" or "I can't find it". The buttons and turns are in eight languages, and the photos do the rest.
- **The learning part.** Every "I can't find it" is counted against the photo that failed. The owner sees which photo loses people and what to do about it. After they change it, the count starts again, so they can see whether the new photo works.

## How it is built

React and TypeScript on AWS Amplify Gen 3: managed Postgres, sign-in and hosting. There is no server of our own.

| Part | Where |
|---|---|
| Tables, access rules, the two visitor functions | `migrations/` |
| Which photo loses people, and advice | `src/lib/insight.ts` |
| Amplify data layer | `src/lib/amplifyStore.ts` |
| "Try it on this device" data layer | `src/lib/deviceStore.ts` |
| Screens | `src/pages/` |

**Visitors never touch a table.** Signed-out users have no grants at all. They can call two database functions, `open_walk` and `mark_walk`, and only with the 144-bit secret in their link. The database keeps a hash of that secret, never the secret. A link can be for one visit, a day or a week, and ending it works at once. What a visitor receives never includes the owner, the name of the place or the label on the link.

**Photos** are shrunk on the phone to about 100 KB. Drawing them again also removes the camera's location data before anything is sent.

**Bad signal** is normal in a lane. All photos arrive at the start, and button presses wait on the phone until they can be sent.

## Run it

```bash
npm install
npm run dev      # no backend needed: everything stays in this browser
npm test         # the counting rules
PSQL="psql -U postgres" scripts/check-rules.sh   # 19 access checks on a throwaway database
```

The sample walk uses drawings of a place that does not exist.

## Put it on AWS Amplify

`amplify.jsonc` describes the whole app: the build, email sign-in and the database. With the AWS CLI signed in to your account:

```bash
aws amplifygen3 create                # the app and its backend
aws amplifygen3 deploy                # a preview: applies migrations/ and builds the site
aws amplifygen3 deploy -e production
```

Amplify gives every build its own `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY`, so there is nothing to copy by hand and no secret in this repo.

## The AWS Amplify skill

The app was built with an AI coding assistant that followed the `aws-amplify` skill from the AWS Agent Toolkit. The skill (version 3) was then installed with `aws agent-toolkit add-skill --skill-name aws-amplify` and the finished code was checked against its lists. That check led to two changes:

- `migrations/20261227220000_owner_indexes.sql`: an index for every column that an access rule filters on.
- `vite.config.ts`: a content security policy inside the page, because a static site on Amplify can't set response headers.

MIT licence.
