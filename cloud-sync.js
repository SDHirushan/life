/* Establish one verified Supabase identity before loading the planner. */
(() => {
  'use strict';
  const el = id => document.getElementById(id);
  const root = document.documentElement;
  const form = el('auth-form');
  const password = el('lqc-pass');
  const email = el('lqc-email');
  const account = el('lifequest-cloud-dialog');
  const cfg = window.LIFEQUEST_CLOUD_CONFIG;
  const screen = el('auth-status');
  let mode, client, owner, profile, expiry;
  let ended = false;
  let recovery = new URLSearchParams(location.hash.slice(1)).get('type') === 'recovery';
  const active = () => Boolean(owner) && !ended;
  const redirect = location.protocol === 'https:' || location.protocol === 'http:'
    ? location.origin + location.pathname : undefined;

  function message(text, error = false) {
    screen.textContent = text;
    screen.classList.toggle('error', error);
  }
  function show(next) {
    mode = next;
    password.value = '';
    const [title, submit] = {
      login:['Sign in to your roadmap','Sign in'],
      signup:['Create your account','Create account'],
      forgot:['Reset your password','Send reset link'],
      reset:['Choose a new password','Update password'],
      loading:['Opening your roadmap',''],
      blocked:['Roadmap locked','']
    }[next];
    el('auth-title').textContent = title;
    form.hidden = !submit;
    el('lqc-signin').textContent = submit;
    el('lqc-signup').textContent = next === 'login' ? 'Create account' : 'Back to sign in';
    el('lqc-signup').hidden = next === 'reset';
    el('lqc-forgot').hidden = next !== 'login';
    el('email-field').hidden = email.disabled = next === 'reset';
    el('password-field').hidden = password.disabled = next === 'forgot';
    password.autocomplete = next === 'login' ? 'current-password' : 'new-password';
    password.minLength = next === 'login' ? 1 : 8;
    el('password-label').textContent = next === 'login' ? 'Password' : 'Password · 8 or more characters';
    el('auth-retry').hidden = next !== 'blocked';
    el('auth-exit').hidden = next !== 'reset' && !(next === 'blocked' && owner);
    message(next === 'loading' ? 'Checking your session…' : '');
  }
  function block() {
    show('blocked');
    message('We could not verify your account or load your saved data. Check your connection and try again.', true);
  }

  function report(state) {
    const messages = {
      saving:'Saving…',
      saved:'Saved ✓',
      error:'Changes are still in this tab. Check your connection and choose Save now in Account.',
      conflict:'Another tab or device saved a newer version. Copy any unsaved edits before reloading.'
    };
    const error = state === 'error' || state === 'conflict';
    el('lqc-status').textContent = messages[state];
    el('lqc-status').classList.toggle('error',error);
    el('lifequest-cloud-open').classList.toggle('error',error);
    el('lifequest-cloud-open').textContent = error ? 'Account · Unsaved' : 'Account';
    el('lqc-reload').hidden = state !== 'conflict';
    el('lqc-backup').hidden = state === 'conflict';
    for (const id of ['hq-save','review-status']) {
      el(id).textContent = messages[state];
      el(id).classList.toggle('save-error',error);
    }
    if (error && window.toast) window.toast(messages[state]);
  }

  // The planner's scripts have module-level state. Never reuse it for another
  // account. Lock synchronously, then discard the document and its object URLs.
  function lock() {
    ended = true;
    clearTimeout(expiry);
    root.classList.add('lq-locked','lq-photos-locked');
    for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
    el('dream-photo').removeAttribute('src');
    profile?.dispose();
    show('loading');
    message('Closing your roadmap…');
  }
  function leave() {
    if (ended) return;
    lock();
    location.reload();
  }

  async function openPlanner() {
    try {
      const {data, error} = await client.auth.getUser();
      if (!active()) return;
      if (error || !data?.user || data.user.id !== owner || data.user.is_anonymous) return block();
      if (recovery) return show('reset');
      message('Loading your private roadmap…');
      const loaded = await window.openLifeQuestAccount(client, owner, active, report);
      if (!active()) return;
      profile = loaded;
      window.LQAccount = profile;
      el('lqc-user').textContent = data.user.email;
      // Dynamic classic scripts with async=false preserve the existing order.
      const scripts = el('planner-scripts').content.querySelectorAll('script');
      await Promise.all([...scripts].map(source => new Promise((resolve,reject) => {
        const script = document.createElement('script');
        script.async = false;
        script.src = source.src;
        script.onload = resolve;
        script.onerror = reject;
        document.body.appendChild(script);
      })));
      if (!active()) return;
      if (!window.LQEditor || !window.LQHierarchy) return block();
      email.value = password.value = '';
      root.classList.remove('lq-locked','lq-photos-locked');
    } catch {
      if (active()) block();
    }
  }

  function onAuth(event, session) {
    if (ended) return;
    const id = session?.user?.id;
    if (owner && (!id || id !== owner || event === 'SIGNED_OUT')) return leave();
    if (!id) {
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_OUT') show('login');
      return;
    }
    if (event === 'PASSWORD_RECOVERY') recovery = true;
    // Refreshes update the deadline without reloading or replacing edits.
    clearTimeout(expiry);
    if (session.expires_at) {
      expiry = setTimeout(leave, Math.max(0, session.expires_at * 1000 - Date.now()));
    }
    if (owner) return;
    owner = id;
    show('loading');
    // Supabase holds its auth lock while notifying subscribers.
    setTimeout(openPlanner, 0);
  }

  el('lqc-signup').onclick = () => show(mode === 'login' ? 'signup' : 'login');
  el('lqc-forgot').onclick = () => show('forgot');
  el('auth-retry').onclick = () => location.reload();
  form.onsubmit = async event => {
    event.preventDefault();
    if (form.hidden || ended || !client) return;
    const action = mode;
    const credentials = {email:email.value.trim(), password:password.value};
    password.value = '';
    const buttons = form.querySelectorAll('button');
    buttons.forEach(button => button.disabled = true);
    message('Please wait…');
    try {
      if (action === 'forgot') {
        const result = await client.auth.resetPasswordForEmail(credentials.email,{redirectTo:redirect});
        if (result.error) throw result.error;
        show('login');
        message('If your account exists, check your email for a reset link.');
      } else if (action === 'reset') {
        const result = await client.auth.updateUser({password:credentials.password});
        if (result.error) throw result.error;
        recovery = false;
        show('loading');
        await openPlanner();
      } else {
        const result = action === 'signup'
          ? await client.auth.signUp({...credentials, options:{emailRedirectTo:redirect}})
          : await client.auth.signInWithPassword(credentials);
        if (result.error) throw result.error;
        if (!result.data.session) {
          show('login');
          message('Check your email for a confirmation link, then sign in.');
        }
      }
    } catch (error) {
      message(action === 'login' ? 'Could not sign in. Check your email, password and connection.' :
        error.message || 'Request failed. Please try again.', true);
    } finally {
      buttons.forEach(button => button.disabled = false);
    }
  };

  let sessionKey;
  async function signOut() {
    if (ended) return;
    if (profile?.uploading) {
      el('lqc-status').textContent = 'Wait for your photo upload to finish before signing out.';
      return;
    }
    if (profile?.dirty) {
      try { await profile.flush(); }
      catch {
        if (!confirm('Some changes are unsaved. Sign out and discard those changes?')) return;
      }
    }
    if (ended) return;
    lock();
    try {
      const {error} = await client.auth.signOut({scope:'local'});
      if (error) throw error;
    } catch {
      // Also close this browser's session if the auth server is unreachable.
      const stored = JSON.parse(localStorage.getItem(sessionKey) || 'null');
      if (stored?.user?.id === owner) localStorage.removeItem(sessionKey);
    }
    location.reload();
  }

  el('auth-exit').onclick = el('lqc-signout').onclick = signOut;
  el('lifequest-cloud-open').onclick = () => account.showModal();
  el('lqc-close').onclick = () => account.close();
  el('lqc-backup').onclick = () => profile.flush().catch(() => {});
  el('lqc-reload').onclick = () => {
    if (confirm('Discard unsaved changes in this tab and load the saved version?')) leave();
  };
  window.addEventListener('beforeunload', event => {
    if (!ended && profile?.dirty) {
      event.preventDefault();
      event.returnValue = true;
    }
  });
  window.addEventListener('pagehide', event => { if (event.persisted) lock(); });
  window.addEventListener('pageshow', event => { if (event.persisted) location.reload(); });

  try {
    if (!cfg?.url?.startsWith('https://') || !cfg.publishableKey || !window.supabase) return block();
    sessionKey = 'sb-' + new URL(cfg.url).hostname.split('.')[0] + '-auth-token';
    client = window.supabase.createClient(cfg.url, cfg.publishableKey, {
      auth:{storageKey:sessionKey, persistSession:true, autoRefreshToken:true, detectSessionInUrl:true}
    });
    window.addEventListener('storage', event => {
      if (!owner || ended || (event.key && event.key !== sessionKey)) return;
      try {
        if (JSON.parse(event.newValue || 'null')?.user?.id !== owner) leave();
      } catch { leave(); }
    });
    client.auth.onAuthStateChange(onAuth);
  } catch { block(); }
})();
