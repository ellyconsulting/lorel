/* Lorel Brand Brain: Datenschicht auf Supabase.
   Stellt dieselbe Schnittstelle bereit, die die App bisher genutzt hat
   (window.claude.use('db') / ('user')), damit index.html fast unverändert bleibt.
   Alle Daten liegen in einer Tabelle public.docs (col, id, data jsonb). */
(function () {
  'use strict';
  const cfg = window.LOREL_CONFIG || {};
  const sb = window.supabase.createClient(cfg.url, cfg.anonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.lorelSb = sb;

  /* ---------- Login ---------- */
  let sessionP = null;
  function gate() {
    if (sessionP) return sessionP;
    sessionP = (async () => {
      const { data } = await sb.auth.getSession();
      if (data && data.session) return data.session;
      return await showLogin();
    })();
    return sessionP;
  }

  function showLogin() {
    return new Promise(resolve => {
      const ov = document.createElement('div');
      ov.id = 'lgOv';
      ov.innerHTML = `
        <form class="lg" id="lgF" autocomplete="on">
          <div class="logo lgLogo">lorel<i>.</i></div>
          <p class="lgSub">Brand Brain</p>
          <label for="lgE">E-Mail</label>
          <input id="lgE" type="email" autocomplete="username" required>
          <label for="lgP">Passwort</label>
          <input id="lgP" type="password" autocomplete="current-password" minlength="8" required>
          <button class="btn" type="submit" id="lgGo">Anmelden</button>
          <button class="lgAlt" type="button" id="lgMode">Erstes Mal hier? Konto anlegen</button>
          <div class="lgMsg" id="lgMsg" role="status"></div>
        </form>`;
      document.body.appendChild(ov);
      let signup = false;
      const $ = id => document.getElementById(id);
      $('lgMode').addEventListener('click', () => {
        signup = !signup;
        $('lgGo').textContent = signup ? 'Konto anlegen' : 'Anmelden';
        $('lgMode').textContent = signup ? 'Schon ein Konto? Anmelden' : 'Erstes Mal hier? Konto anlegen';
        $('lgP').autocomplete = signup ? 'new-password' : 'current-password';
        $('lgMsg').textContent = signup ? 'Passwort mit mindestens 8 Zeichen.' : '';
      });
      $('lgF').addEventListener('submit', async e => {
        e.preventDefault();
        const email = $('lgE').value.trim(), password = $('lgP').value;
        $('lgMsg').textContent = signup ? 'Konto wird angelegt…' : 'Meldet an…';
        try {
          const r = signup
            ? await sb.auth.signUp({ email, password })
            : await sb.auth.signInWithPassword({ email, password });
          if (r.error) throw r.error;
          if (!r.data.session) { $('lgMsg').textContent = 'Fast fertig: Bitte bestätige den Link in deiner E-Mail und melde dich dann an.'; return; }
          ov.remove();
          resolve(r.data.session);
        } catch (err) {
          const m = String(err && err.message || '');
          $('lgMsg').textContent = /invalid login/i.test(m) ? 'E-Mail oder Passwort stimmt nicht.'
            : /already registered/i.test(m) ? 'Die E-Mail hat schon ein Konto. Bitte anmelden.'
            : 'Hat nicht geklappt: ' + m;
        }
      });
    });
  }

  /* ---------- Cache + Realtime ---------- */
  const cache = {};          // col -> Map(id -> data)
  const loaded = {};         // col -> Promise
  const subs = {};           // col -> Set(fn)
  let channel = null;

  function notify(col) { (subs[col] || []).forEach(fn => { try { fn(); } catch (e) { console.error(e); } }); }

  async function loadCol(col) {
    if (loaded[col]) return loaded[col];
    loaded[col] = (async () => {
      const m = new Map();
      for (let from = 0; ; from += 1000) {
        const { data, error } = await sb.from('docs').select('id,data').eq('col', col).range(from, from + 999);
        if (error) { delete loaded[col]; throw error; }
        data.forEach(r => m.set(r.id, r.data));
        if (data.length < 1000) break;
      }
      cache[col] = m;
    })();
    return loaded[col];
  }

  function ensureChannel() {
    if (channel) return;
    channel = sb.channel('docs-all')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'docs' }, p => {
        const row = p.new && p.new.col ? p.new : p.old;
        if (!row || !row.col || !cache[row.col]) return;
        if (p.eventType === 'DELETE') cache[row.col].delete(row.id);
        else cache[row.col].set(row.id, p.new.data);
        notify(row.col);
      })
      .subscribe();
  }

  function listen(col, fn, onErr) {
    (subs[col] = subs[col] || new Set()).add(fn);
    ensureChannel();
    loadCol(col).then(fn, e => { console.error(e); onErr && onErr(e); });
    return () => subs[col].delete(fn);
  }

  const snapDoc = (id, data) => ({ id, exists: data !== undefined, data: () => data });

  function query(col, ord, lim) {
    return {
      orderBy(f, dir) { return query(col, { f, dir: dir || 'asc' }, lim); },
      limit(n) { return query(col, ord, n); },
      onSnapshot(cb, onErr) {
        return listen(col, () => {
          let docs = [...cache[col].entries()].map(([id, d]) => snapDoc(id, d));
          if (ord) {
            const s = ord.dir === 'desc' ? -1 : 1;
            docs.sort((a, b) => {
              const x = a.data()[ord.f], y = b.data()[ord.f];
              return (x > y ? 1 : x < y ? -1 : 0) * s;
            });
          }
          if (lim) docs = docs.slice(0, lim);
          cb({ docs, size: docs.length, empty: !docs.length, metadata: { fromCache: false } });
        }, onErr);
      }
    };
  }

  async function write(col, id, data) {
    const { error } = await sb.from('docs').upsert({ col, id, data, updated_at: new Date().toISOString() });
    if (error) throw error;
    if (cache[col]) { cache[col].set(id, data); notify(col); }
  }

  function doc(path) {
    const i = path.indexOf('/');
    const col = path.slice(0, i), id = path.slice(i + 1);
    return {
      id,
      set: data => write(col, id, data),
      async update(patch) {
        let cur = cache[col] && cache[col].get(id);
        if (cur === undefined) {
          const { data, error } = await sb.from('docs').select('data').eq('col', col).eq('id', id).maybeSingle();
          if (error) throw error;
          if (!data) throw new Error('not found');
          cur = data.data;
        }
        return write(col, id, Object.assign({}, cur, patch));
      },
      async delete() {
        const { error } = await sb.from('docs').delete().eq('col', col).eq('id', id);
        if (error) throw error;
        if (cache[col]) { cache[col].delete(id); notify(col); }
      },
      async get() { await loadCol(col); return snapDoc(id, cache[col].get(id)); },
      onSnapshot(cb, onErr) { return listen(col, () => cb(snapDoc(id, cache[col].get(id))), onErr); }
    };
  }

  const db = { collection: col => query(col), doc };

  window.claude = {
    async use(cap) {
      const s = await gate();
      if (cap === 'db') {
        // Zugriff prüfen: steht die E-Mail auf der Team-Liste?
        const { data, error } = await sb.rpc('is_member');
        if (error || !data) {
          document.body.insertAdjacentHTML('beforeend',
            '<div id="lgOv"><div class="lg"><div class="logo lgLogo">lorel<i>.</i></div><p class="lgSub">Noch kein Zugang</p><p class="lgMsg">Du bist als ' +
            String(s.user.email).replace(/[<>&"]/g, '') +
            ' angemeldet, stehst aber noch nicht auf der Team-Liste. Sag Elly Bescheid.</p><button class="lgAlt" type="button" onclick="lorelSb.auth.signOut().then(()=>location.reload())">Abmelden</button></div></div>');
          return null;
        }
        return db;
      }
      if (cap === 'user') return { id: async () => s.user.id, email: async () => s.user.email };
      return null;
    }
  };
  window.lorelLogout = () => sb.auth.signOut().then(() => location.reload());
})();
