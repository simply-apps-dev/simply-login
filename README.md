# Simply sign in

Three Vite pages use Firebase Authentication and the modular Firebase Web SDK `13.5.1`:

- `/login/create` signs in or creates a Simply account. With `client_id` and `redirect_uri` query parameters, it validates the app registration and presents a consent screen.
- `/developers` activates a developer profile, registers apps, lists the signed-in developer's apps, and creates a copyable sign-in snippet.
- `/demo-app` seeds and exercises a demo client. `/demo-app/callback` reads, checks, displays, then deletes its one-time code.

Firestore reads use one-time `getDoc` and `getDocs` calls. Authentication state uses Firebase Auth's state observer; Firestore does not use snapshot listeners.

## Firebase setup

The Firebase Web app configuration for `simply-logins` is in `src/main.js`.

1. In Firebase Authentication, enable **Email/Password** and **GitHub**. Configure the GitHub OAuth app and its client ID and secret.
2. Add the local development host and production host to Authentication's authorized domains.
3. Install dependencies and start the app with `npm install` and `npm run dev`.
4. Deploy the web app and rules with `firebase deploy --only hosting,firestore:rules`.

Firebase Hosting rewrites are configured in `firebase.json` so direct visits to the app routes serve the Vite SPA.

## Demo app setup

Visit `/demo-app`, sign in to Simply, then select **Seed demo app**. This creates `apps/simply-demo` with the current site's `/demo-app/callback` URL and activates the signed-in profile's developer flag. If you change the local host or port, seed again from the account that owns the demo app to update its callback URL.

## Security scope

The rules restrict `/users/{uid}` to that user's own account, allow public one-document reads of registered app metadata, limit app listings and writes to each developer, and prevent listing auth codes. Auth code document IDs contain 256 bits of cryptographic randomness and expire within two minutes. The demo callback deletes a code after use.

This is a client-only demonstration of the requested flow. Because a browser client creates and consumes the Firestore code, it cannot prove to Firestore Rules that a human saw and clicked the consent screen; anyone who obtains a code can read its profile data before expiry. The developer activation flag is also self-service. Use a trusted server for production authorization code issuance/exchange, app review, consent enforcement, and developer approval.
