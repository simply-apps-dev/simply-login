# Simply sign in

This is a plain HTML site in `web/`. It uses Firebase's modular Web SDK `13.5.1` from Google's CDN, so it has no npm install or build step.

- `/login/create` creates or signs into a Simply account; with `client_id` and `redirect_uri`, it validates the registered app and asks for consent.
- `/developers` activates a developer profile, registers apps, lists owned apps, and provides copyable HTML/JS sign-in snippets.
- `/demo-app` seeds and exercises the demo client; `/demo-app/callback` atomically consumes and deletes the short-lived code.

Firestore reads use one-time `getDoc` and `getDocs` calls. Firebase Auth's state observer is used to detect sign-in state; no Firestore snapshot listeners are used.

## Firebase setup

The Firebase Web app configuration for project `simply-logins` is embedded in each HTML page.

1. In Firebase Authentication, enable **Email/Password** and **GitHub**. Configure the GitHub OAuth app and its client ID and secret.
2. Add your hosted domain to Authentication's authorized domains.
3. Deploy the site and Firestore rules with `firebase deploy --only hosting,firestore:rules`.

Firebase Hosting serves files directly from `web/` and has rewrites for the four requested routes. No Vite or npm commands are needed.

## Demo app

Visit `/demo-app`, sign in, and choose **Seed demo app**. This creates `apps/simply-demo` with the current site's callback URL and activates the signed-in user's developer flag. If the host or port changes, seed again from the account that owns the demo app.

## Security scope

The rules restrict `/users/{uid}` to that user's document, allow public one-document reads of app metadata, limit app management to each developer, and prevent listing auth codes. Code IDs contain 256 bits of cryptographic randomness and expire within two minutes.

This browser-only flow is a demonstration. Firestore Rules cannot prove that a person saw the consent page before a client creates a code, and anyone who obtains a code can read its profile data before expiry. Developer activation is also self-service. Use a trusted server for production consent enforcement, authorization-code exchange, and developer approval.
