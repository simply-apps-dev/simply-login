import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GithubAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import './style.css';
import './pages.css';

const firebaseConfig = {
  apiKey: 'AIzaSyDiKsDSkWyitj3y-4DrmqydLWLB9QPOdsA',
  authDomain: 'simply-logins.firebaseapp.com',
  projectId: 'simply-logins',
  storageBucket: 'simply-logins.firebasestorage.app',
  messagingSenderId: '639155038819',
  appId: '1:639155038819:web:19415bec437d0c0f0fa656',
  measurementId: 'G-18JGGTT4WB',
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const githubProvider = new GithubAuthProvider();
const root = document.querySelector('#app');
const DEMO_ID = 'simply-demo';
let currentUser = null;
let authReadyResolve;
const authReady = new Promise((resolve) => { authReadyResolve = resolve; });
let authInitialized = false;

// Auth state only: Firestore data is always fetched with one-time getDoc/getDocs calls.
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (!authInitialized) {
    authInitialized = true;
    authReadyResolve(user);
  }
});

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);
const $ = (selector, parent = document) => parent.querySelector(selector);

function shell(content, title = 'Simply') {
  document.title = `${title} — Simply`;
  root.innerHTML = `
    <div class="page-shell">
      <header class="topbar">
        <a class="brand" href="/demo-app" aria-label="Simply home"><span class="brand-mark">s</span><span>simply</span></a>
        <nav class="site-nav"><a href="/developers">Developer portal</a><a href="/demo-app">Demo</a></nav>
      </header>
      ${content}
      <footer class="footer"><span>© 2026 Simply</span><span>Made for the next thing.</span></footer>
    </div>`;
}

function setStatus(element, message, kind = 'info') {
  if (!element) return;
  element.textContent = message;
  element.className = `status ${kind}`;
}

function friendlyError(error) {
  const messages = {
    'auth/email-already-in-use': 'An account already uses that email. Try signing in.',
    'auth/invalid-credential': 'That email and password combination did not work.',
    'auth/weak-password': 'Choose a password with at least 6 characters.',
    'auth/popup-closed-by-user': 'The GitHub sign-in window was closed before finishing.',
    'auth/popup-blocked': 'Your browser blocked the GitHub sign-in window. Allow pop-ups and try again.',
    'auth/unauthorized-domain': 'This site domain must be allowed in Firebase Authentication settings.',
    'permission-denied': 'Firestore rules blocked this request. Check that the latest firestore.rules are deployed.',
  };
  return messages[error.code] || error.message || 'Something went wrong. Please try again.';
}

async function saveUserProfile(user, provider, requestedDev = false) {
  const profileRef = doc(db, 'users', user.uid);
  await runTransaction(db, async (transaction) => {
    const snapshot = await transaction.get(profileRef);
    const old = snapshot.exists() ? snapshot.data() : null;
    transaction.set(profileRef, {
      email: user.email || '',
      displayName: user.displayName || user.email?.split('@')[0] || 'Simply user',
      provider,
      isDevAccount: old ? old.isDevAccount === true : requestedDev,
      createdAt: old?.createdAt ?? serverTimestamp(),
    });
  });
}

function profileProvider(user) {
  return user.providerData.some((item) => item.providerId === 'github.com') ? 'github.com' : 'password';
}

function renderAccountProfile(user, data = {}) {
  return `<section class="profile-panel">
    <div class="account-avatar">${esc((user.displayName || user.email || 'S').slice(0, 1).toUpperCase())}</div>
    <div class="account-copy"><span class="account-kicker">SIMPLY ACCOUNT</span>
      <strong>${esc(data.displayName || user.displayName || 'Simply user')}</strong>
      <span>${esc(data.email || user.email || '')}</span>
      <span class="account-badge">${data.isDevAccount ? 'Developer account' : 'Simply account'}</span>
    </div><button class="signout-button" id="signout" type="button">Sign out</button>
  </section>`;
}

function loginMarkup() {
  return `<section class="auth-layout" aria-labelledby="page-title">
    <div class="intro"><div class="eyebrow"><span class="eyebrow-dot"></span> YOUR SPACE, READY WHEN YOU ARE</div>
      <h1 id="page-title">Good to have<br />you <em>here.</em></h1>
      <p>One little account to get you where you’re going.</p>
      <div class="decor-card" aria-hidden="true"><div class="decor-orbit orbit-one"></div><div class="decor-orbit orbit-two"></div><div class="decor-sun"></div><span class="decor-star star-a">✳</span><span class="decor-star star-b">✳</span><span class="decor-caption">make yourself at home</span></div>
    </div>
    <div class="auth-card" id="auth-card">
      <div class="card-heading"><div><div class="eyebrow card-eyebrow">WELCOME TO SIMPLY</div><h2 id="form-title">Sign in</h2></div><div class="avatar-stamp" aria-hidden="true">✦</div></div>
      <div class="mode-switch" role="tablist" aria-label="Account action">
        <button class="mode-button active" id="signin-tab" type="button" role="tab" aria-selected="true">Sign in</button>
        <button class="mode-button" id="signup-tab" type="button" role="tab" aria-selected="false">Create account</button>
      </div>
      <form id="email-form">
        <label class="field-label" for="email">Email address</label>
        <div class="input-wrap"><span class="input-icon" aria-hidden="true">✉</span><input id="email" name="email" type="email" autocomplete="email" placeholder="you@example.com" required /></div>
        <label class="field-label password-label" for="password">Password</label>
        <div class="input-wrap"><span class="input-icon lock-icon" aria-hidden="true">⌑</span><input id="password" name="password" type="password" autocomplete="current-password" placeholder="At least 6 characters" minlength="6" required /><button class="show-password" type="button">Show</button></div>
        <div class="signup-fields" id="signup-fields" hidden>
          <label class="field-label" for="display-name">Your name</label>
          <div class="input-wrap"><span class="input-icon" aria-hidden="true">♙</span><input id="display-name" name="displayName" type="text" autocomplete="name" placeholder="What should we call you?" maxlength="80" /></div>
          <label class="dev-toggle" for="dev-account"><span class="toggle-copy"><strong>Create a Developer Account</strong><small>Register apps that let others sign in with Simply</small></span><input id="dev-account" type="checkbox" /><span class="switch" aria-hidden="true"></span></label>
        </div>
        <button class="primary-button" id="email-submit" type="submit"><span>Create account</span><span aria-hidden="true">↗</span></button>
      </form>
      <div class="separator"><span></span><small>OR CONTINUE WITH</small><span></span></div>
      <button id="github-button" class="github-button" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.53v-2.02c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.24-1.62-1.24-1.62-1.02-.7.08-.69.08-.69 1.12.08 1.71 1.15 1.71 1.15 1 .1.77 1.94 3.4 1.45.1-.72.4-1.21.72-1.49-2.47-.28-5.06-1.24-5.06-5.5 0-1.22.44-2.22 1.15-3-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.15a10.6 10.6 0 0 1 5.55 0c2.11-1.44 3.05-1.15 3.05-1.15.61 1.54.23 2.68.11 2.96.72.78 1.15 1.78 1.15 3 0 4.27-2.6 5.21-5.08 5.49.4.35.76 1.02.76 2.06V22c0 .3.2.64.77.53A11.1 11.1 0 0 0 12 .9Z"/></svg><span>Continue with GitHub</span></button>
      <p class="terms-note">By continuing, you agree to keep things kind<br />and use Simply responsibly.</p>
      <div id="status" class="status" role="status" aria-live="polite"></div>
      <div id="signed-area"></div>
    </div>
  </section>`;
}

async function renderLogin() {
  shell(loginMarkup(), 'Sign in');
  const params = new URLSearchParams(location.search);
  const clientId = params.get('client_id');
  const redirectUri = params.get('redirect_uri');
  const oauth = clientId !== null || redirectUri !== null;
  const status = $('#status');
  let registeredApp = null;

  if (oauth) {
    if (!clientId || !redirectUri) {
      setStatus(status, 'This sign-in link is missing its client ID or redirect URL.', 'error');
      $('#email-form').hidden = true;
      $('.separator').hidden = true;
      $('#github-button').hidden = true;
      $('.mode-switch').hidden = true;
      return;
    }
    try {
      const appSnapshot = await getDoc(doc(db, 'apps', clientId));
      if (!appSnapshot.exists()) throw new Error('This Simply app is not registered.');
      registeredApp = appSnapshot.data();
      const target = new URL(redirectUri);
      const localTarget = ['localhost', '127.0.0.1'].includes(target.hostname);
      if (registeredApp.clientId !== clientId || registeredApp.redirectUri !== redirectUri || (target.protocol !== 'https:' && !(localTarget && target.protocol === 'http:')) || target.username || target.password || target.hash) {
        throw new Error('The redirect URL does not match this app’s registered URL.');
      }
    } catch (error) {
      setStatus(status, error.code ? friendlyError(error) : error.message, 'error');
      $('#email-form').hidden = true;
      $('.separator').hidden = true;
      $('#github-button').hidden = true;
      $('.mode-switch').hidden = true;
      return;
    }
  }

  let mode = 'signin';
  const form = $('#email-form');
  const email = $('#email');
  const password = $('#password');
  const displayName = $('#display-name');
  const devToggle = $('#dev-account');
  const signedArea = $('#signed-area');

  function setMode(next) {
    mode = next;
    const signup = mode === 'signup';
    $('#form-title').textContent = signup ? 'Create your account' : 'Sign in';
    $('#email-submit span:first-child').textContent = signup ? 'Create Simply account' : 'Sign in';
    $('#signup-fields').hidden = !signup;
    displayName.required = signup;
    password.autocomplete = signup ? 'new-password' : 'current-password';
    $('#signin-tab').classList.toggle('active', !signup);
    $('#signup-tab').classList.toggle('active', signup);
    $('#signin-tab').setAttribute('aria-selected', String(!signup));
    $('#signup-tab').setAttribute('aria-selected', String(signup));
    setStatus(status, '');
  }
  $('#signin-tab').addEventListener('click', () => setMode('signin'));
  $('#signup-tab').addEventListener('click', () => setMode('signup'));
  $('.show-password').addEventListener('click', (event) => {
    const visible = password.type === 'text';
    password.type = visible ? 'password' : 'text';
    event.currentTarget.textContent = visible ? 'Show' : 'Hide';
  });

  async function showAccount(user) {
    $('#email-form').hidden = true;
    $('.separator').hidden = true;
    $('#github-button').hidden = true;
    $('.mode-switch').hidden = true;
    try {
      let profileSnapshot = await getDoc(doc(db, 'users', user.uid));
      if (!profileSnapshot.exists()) {
        await saveUserProfile(user, profileProvider(user), false);
        profileSnapshot = await getDoc(doc(db, 'users', user.uid));
      }
      const profile = profileSnapshot.data() || {};
      if (oauth) {
        $('#form-title').textContent = 'One last thing';
        signedArea.innerHTML = `<section class="consent-card"><span class="account-kicker">SIMPLY SIGN IN</span><h3>${esc(registeredApp.appName)} wants you to sign in with Simply</h3>${renderAccountProfile(user, profile)}<p class="consent-copy">This shares your name and email address with this app.</p><div class="button-row"><button class="secondary-button" id="cancel-consent" type="button">Cancel</button><button class="primary-button" id="allow-consent" type="button"><span>Allow</span><span aria-hidden="true">↗</span></button></div></section>`;
        $('#cancel-consent').addEventListener('click', () => returnOAuthError(redirectUri, 'access_denied'));
        $('#allow-consent').addEventListener('click', async (event) => {
          const button = event.currentTarget;
          button.disabled = true;
          setStatus(status, 'Preparing a secure sign-in code…');
          try {
            const code = secureRandomHex(32);
            await setDoc(doc(db, 'authCodes', code), {
              clientId,
              uid: user.uid,
              email: profile.email || user.email || '',
              displayName: profile.displayName || user.displayName || 'Simply user',
              expiresAt: Timestamp.fromMillis(Date.now() + 115_000),
            });
            const destination = new URL(redirectUri);
            destination.searchParams.set('code', code);
            window.location.assign(destination.toString());
          } catch (error) {
            button.disabled = false;
            setStatus(status, friendlyError(error), 'error');
          }
        });
      } else {
        $('#form-title').textContent = 'Your Simply account';
        signedArea.innerHTML = `${renderAccountProfile(user, profile)}<p class="portal-prompt">Want to connect your app? <a href="/developers">Visit the Developer Portal ↗</a></p>`;
      }
      $('#signout').addEventListener('click', async () => { await signOut(auth); location.reload(); });
    } catch (error) {
      setStatus(status, friendlyError(error), 'error');
    }
  }

  const user = await authReady;
  if (user) {
    await showAccount(user);
  } else {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!form.reportValidity()) return;
      const button = $('#email-submit');
      button.disabled = true;
      setStatus(status, mode === 'signup' ? 'Creating your account…' : 'Signing you in…');
      try {
        let credential;
        if (mode === 'signup') {
          credential = await createUserWithEmailAndPassword(auth, email.value.trim(), password.value);
          await updateProfile(credential.user, { displayName: displayName.value.trim() });
        } else {
          credential = await signInWithEmailAndPassword(auth, email.value.trim(), password.value);
        }
        await saveUserProfile(credential.user, 'password', mode === 'signup' && devToggle.checked);
        currentUser = credential.user;
        await showAccount(credential.user);
      } catch (error) {
        setStatus(status, friendlyError(error), 'error');
      } finally {
        button.disabled = false;
      }
    });
    $('#github-button').addEventListener('click', async (event) => {
      const button = event.currentTarget;
      button.disabled = true;
      setStatus(status, 'Opening GitHub sign-in…');
      try {
        const credential = await signInWithPopup(auth, githubProvider);
        await saveUserProfile(credential.user, 'github.com', false);
        currentUser = credential.user;
        await showAccount(credential.user);
      } catch (error) {
        setStatus(status, friendlyError(error), 'error');
      } finally {
        button.disabled = false;
      }
    });
  }
}

function safeRedirectUri(value) {
  let parsed;
  try { parsed = new URL(value); } catch { return null; }
  const local = ['localhost', '127.0.0.1'].includes(parsed.hostname);
  if ((!local && parsed.protocol !== 'https:') || (local && !['http:', 'https:'].includes(parsed.protocol)) || parsed.username || parsed.password || parsed.hash) return null;
  return parsed.toString();
}

function makeClientId() {
  return `sim_${secureRandomHex(16)}`;
}

function secureRandomHex(byteLength) {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

function makeSnippet(clientId, redirectUri) {
  const signInUrl = new URL('/login/create', location.origin);
  signInUrl.searchParams.set('client_id', clientId);
  signInUrl.searchParams.set('redirect_uri', redirectUri);
  const href = esc(signInUrl.toString());
  const id = `simply-sign-in-${clientId}`;
  return `<a id="${id}" href="${href}">Sign in with Simply</a>
<script>
  document.getElementById(${JSON.stringify(id)}).addEventListener("click", function (event) {
    event.preventDefault();
    window.location.assign(${JSON.stringify(signInUrl.toString())});
  });
</script>`;
}

async function renderDeveloperPortal() {
  shell(`<main class="content-page"><div class="page-intro"><div class="eyebrow"><span class="eyebrow-dot"></span> BUILD WITH SIMPLY</div><h1>Developer<br /><em>portal.</em></h1><p>Register your app and give people a simple, trusted way to sign in.</p></div><div class="portal-content" id="portal-content"><div class="loading-card">Checking your Simply account…</div></div></main>`, 'Developer Portal');
  const user = await authReady;
  const panel = $('#portal-content');
  if (!user) {
    panel.innerHTML = `<section class="portal-card"><h2>Sign in to continue</h2><p>The developer portal is available to Simply account holders.</p><a class="primary-link" href="/login/create">Go to Simply sign in <span>↗</span></a></section>`;
    return;
  }

  try {
    let profileSnapshot = await getDoc(doc(db, 'users', user.uid));
    if (!profileSnapshot.exists()) {
      await saveUserProfile(user, profileProvider(user));
      profileSnapshot = await getDoc(doc(db, 'users', user.uid));
    }
    let profile = profileSnapshot.data();
    if (!profile.isDevAccount) {
      panel.innerHTML = `<section class="portal-card activation-card"><div class="avatar-stamp">✦</div><span class="account-kicker">YOUR NEXT STEP</span><h2>Activate your Developer Account</h2><p>Register sign-in apps and decide which profile details they can request.</p><button class="primary-button" id="activate-dev"><span>Activate Developer Account</span><span>↗</span></button><div id="portal-status" class="status" role="status" aria-live="polite"></div></section>`;
      $('#activate-dev').addEventListener('click', async (event) => {
        event.currentTarget.disabled = true;
        try {
          await updateDoc(doc(db, 'users', user.uid), { isDevAccount: true });
          renderDeveloperPortal();
        } catch (error) {
          event.currentTarget.disabled = false;
          setStatus($('#portal-status'), friendlyError(error), 'error');
        }
      });
      return;
    }
    await renderActiveDeveloper(user, panel);
  } catch (error) {
    panel.innerHTML = `<section class="portal-card"><h2>Could not load your developer portal</h2><p>${esc(friendlyError(error))}</p></section>`;
  }
}

async function renderActiveDeveloper(user, panel) {
  panel.innerHTML = `<section class="portal-card app-form-card"><div class="card-heading"><div><div class="eyebrow card-eyebrow">DEVELOPER ACCOUNT</div><h2>Register an app</h2></div><div class="avatar-stamp">✦</div></div>
    <form id="app-form"><label class="field-label" for="app-name">App name</label><div class="input-wrap"><input id="app-name" maxlength="80" placeholder="My awesome app" required /></div>
    <label class="field-label password-label" for="redirect-uri">Redirect URI</label><div class="input-wrap"><input id="redirect-uri" type="url" placeholder="https://example.com/auth/callback" required /></div>
    <p class="helper-copy">Use HTTPS in production. Localhost is allowed for development. This exact URL must handle the returned <code>code</code>.</p>
    <button class="primary-button" type="submit"><span>Register app</span><span>↗</span></button><div id="create-status" class="status" role="status" aria-live="polite"></div></form>
  </section><section class="apps-section"><div class="section-heading"><div><span class="account-kicker">YOUR CONNECTIONS</span><h2>Registered apps</h2></div><span id="app-count" class="count-pill">…</span></div><div id="app-list" class="app-list"><div class="loading-card">Loading your apps…</div></div></section>`;

  const list = $('#app-list');
  async function loadApps() {
    list.innerHTML = '<div class="loading-card">Loading your apps…</div>';
    const appsQuery = query(collection(db, 'apps'), where('ownerUid', '==', user.uid));
    const snapshots = await getDocs(appsQuery);
    $('#app-count').textContent = String(snapshots.size);
    if (snapshots.empty) {
      list.innerHTML = '<div class="empty-card">No apps yet. Register your first app above.</div>';
      return;
    }
    list.innerHTML = snapshots.docs.map((snapshot) => {
      const data = snapshot.data();
      return `<article class="app-card" data-client-id="${esc(snapshot.id)}"><div class="app-card-head"><div><h3>${esc(data.appName)}</h3><p>${esc(data.redirectUri)}</p></div><span class="client-pill">${esc(snapshot.id)}</span></div><label class="field-label snippet-label" for="snippet-${esc(snapshot.id)}">Sign in with Simply button snippet</label><textarea id="snippet-${esc(snapshot.id)}" class="snippet-box" readonly>${makeSnippet(snapshot.id, data.redirectUri)}</textarea><button class="copy-button" type="button">Copy snippet</button></article>`;
    }).join('');
    list.querySelectorAll('.app-card').forEach((card) => {
      card.querySelector('.copy-button').addEventListener('click', async (event) => {
        const textarea = card.querySelector('.snippet-box');
        try {
          await navigator.clipboard.writeText(textarea.value);
          event.currentTarget.textContent = 'Copied';
          setTimeout(() => { event.currentTarget.textContent = 'Copy snippet'; }, 1600);
        } catch {
          textarea.focus(); textarea.select();
          setStatus($('#create-status'), 'Snippet selected. Copy it with Ctrl+C or Command+C.', 'info');
        }
      });
    });
  }

  $('#app-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    if (!form.reportValidity()) return;
    const status = $('#create-status');
    const button = form.querySelector('button[type="submit"]');
    const redirectUri = safeRedirectUri($('#redirect-uri').value.trim());
    if (!redirectUri) return setStatus(status, 'Enter a valid HTTPS URL (or a localhost URL for development), without a fragment.', 'error');
    const appName = $('#app-name').value.trim();
    if (!appName) return setStatus(status, 'Enter an app name.', 'error');
    button.disabled = true;
    setStatus(status, 'Registering your app…');
    try {
      const clientId = makeClientId();
      await setDoc(doc(db, 'apps', clientId), {
        appName,
        clientId,
        redirectUri,
        ownerUid: user.uid,
        createdAt: serverTimestamp(),
      });
      form.reset();
      setStatus(status, 'App registered. Add the snippet to your sign-in page.', 'success');
      await loadApps();
    } catch (error) {
      setStatus(status, friendlyError(error), 'error');
    } finally {
      button.disabled = false;
    }
  });

  try { await loadApps(); } catch (error) { list.innerHTML = `<div class="empty-card">${esc(friendlyError(error))}</div>`; }
}

async function renderDemo() {
  shell(`<main class="demo-page"><div class="demo-orb" aria-hidden="true">s</div><div class="eyebrow"><span class="eyebrow-dot"></span> A TINY DEMO</div><h1>Sign in, <em>simply.</em></h1><p class="demo-lede">This demo shows how another app can use Simply sign-in.</p><section class="demo-card"><div class="demo-app-icon">✦</div><div class="demo-app-title"><span class="account-kicker">DEMO CLIENT APP</span><h2>Simply Demo</h2><p>Demo access requested: name and email</p></div><div id="demo-button-slot" class="demo-button-slot"></div><div class="demo-divider"></div><div class="seed-row"><div><strong>First time here?</strong><small>Seed the demo client app in Firestore.</small></div><button id="seed-demo" class="outline-button" type="button">Seed demo app</button></div><div id="demo-status" class="status" role="status" aria-live="polite"></div></section><a class="subtle-link" href="/developers">Build your own Simply sign-in app ↗</a></main>`, 'Demo App');
  const user = await authReady;
  const slot = $('#demo-button-slot');
  const callback = `${location.origin}/demo-app/callback`;
  const demoDoc = await getDoc(doc(db, 'apps', DEMO_ID));
  if (demoDoc.exists() && demoDoc.data().redirectUri === callback) {
    const login = new URL('/login/create', location.origin);
    login.searchParams.set('client_id', DEMO_ID);
    login.searchParams.set('redirect_uri', callback);
    slot.innerHTML = `<a class="primary-link demo-signin" href="${esc(login.toString())}">Sign in with Simply <span>↗</span></a>`;
  } else {
    slot.innerHTML = '<div class="demo-placeholder">Seed the demo app to enable sign-in.</div>';
  }
  $('#seed-demo').addEventListener('click', async (event) => {
    const button = event.currentTarget;
    const status = $('#demo-status');
    if (!user) {
      setStatus(status, 'Sign in to Simply first, then return here to seed the demo.', 'error');
      return;
    }
    button.disabled = true;
    setStatus(status, 'Seeding the demo app…');
    try {
      const profileRef = doc(db, 'users', user.uid);
      const profile = await getDoc(profileRef);
      if (!profile.exists()) await saveUserProfile(user, profileProvider(user), true);
      else if (!profile.data().isDevAccount) await updateDoc(profileRef, { isDevAccount: true });
      const existing = await getDoc(doc(db, 'apps', DEMO_ID));
      if (existing.exists() && existing.data().ownerUid !== user.uid) {
        throw new Error('The demo app is already seeded by another account.');
      }
      if (!existing.exists()) {
        await setDoc(doc(db, 'apps', DEMO_ID), {
          appName: 'Simply Demo',
          clientId: DEMO_ID,
          redirectUri: callback,
          ownerUid: user.uid,
          createdAt: serverTimestamp(),
        });
      } else if (existing.data().redirectUri !== callback) {
        await updateDoc(doc(db, 'apps', DEMO_ID), { redirectUri: callback });
      }
      setStatus(status, 'Demo app is ready. Refreshing sign-in button…', 'success');
      renderDemo();
    } catch (error) {
      setStatus(status, friendlyError(error), 'error');
    } finally {
      button.disabled = false;
    }
  });
}

async function renderDemoCallback() {
  shell(`<main class="callback-page"><div class="eyebrow"><span class="eyebrow-dot"></span> SIMPLY DEMO</div><section id="callback-content" class="callback-card"><div class="loading-card">Checking your sign-in…</div></section></main>`, 'Sign-in result');
  const content = $('#callback-content');
  const params = new URLSearchParams(location.search);
  if (params.get('error') === 'access_denied') {
    content.innerHTML = '<div class="callback-icon muted">↩</div><h1>Sign-in cancelled</h1><p>You chose not to share your Simply profile with the demo app.</p><a class="outline-link" href="/demo-app">Back to demo</a>';
    return;
  }
  const code = params.get('code');
  if (!code || !/^[a-f0-9]{64}$/.test(code)) {
    content.innerHTML = '<div class="callback-icon muted">?</div><h1>No sign-in code</h1><p>Return to the demo app and start the sign-in flow again.</p><a class="outline-link" href="/demo-app">Back to demo</a>';
    return;
  }
  try {
    const codeRef = doc(db, 'authCodes', code);
    const consumed = await runTransaction(db, async (transaction) => {
      const codeSnapshot = await transaction.get(codeRef);
      if (!codeSnapshot.exists()) throw new Error('This sign-in code was not found or has already been used.');
      const data = codeSnapshot.data();
      if (data.clientId !== DEMO_ID) throw new Error('This code was created for a different app.');
      if (!(data.expiresAt instanceof Timestamp) || data.expiresAt.toMillis() <= Date.now()) {
        transaction.delete(codeRef);
        return { expired: true, data: null };
      }
      transaction.delete(codeRef);
      return { expired: false, data };
    });
    if (consumed.expired) throw new Error('This sign-in code expired. Please try again.');
    const data = consumed.data;
    content.innerHTML = `<div class="callback-icon">✓</div><div class="eyebrow callback-eyebrow">SIGNED IN WITH SIMPLY</div><h1>Welcome, ${esc(data.displayName || 'friend')}.</h1><p>Your demo app received this Simply profile:</p><div class="received-profile"><span class="account-kicker">NAME</span><strong>${esc(data.displayName || 'Simply user')}</strong><span class="account-kicker">EMAIL</span><strong>${esc(data.email || 'No email provided')}</strong></div><p class="consumed-note">This sign-in code has now been used and deleted.</p><a class="outline-link" href="/demo-app">Back to demo</a>`;
  } catch (error) {
    content.innerHTML = `<div class="callback-icon muted">!</div><h1>Could not sign you in</h1><p>${esc(error.message || friendlyError(error))}</p><a class="outline-link" href="/demo-app">Back to demo</a>`;
  }
}

function returnOAuthError(redirectUri, error) {
  const destination = new URL(redirectUri);
  destination.searchParams.set('error', error);
  window.location.assign(destination.toString());
}

await authReady;
const path = location.pathname.replace(/\/+$/, '') || '/';
if (path === '/login/create') await renderLogin();
else if (path === '/developers') await renderDeveloperPortal();
else if (path === '/demo-app/callback') await renderDemoCallback();
else if (path === '/demo-app' || path === '/') await renderDemo();
else shell(`<main class="callback-page"><section class="callback-card"><h1>Page not found</h1><a class="outline-link" href="/demo-app">Back to Simply</a></section></main>`, 'Not found');
