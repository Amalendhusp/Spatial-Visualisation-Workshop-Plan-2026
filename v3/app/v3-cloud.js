/* Flat↔Form V3 authenticated cloud adapter. Loaded after cloud-sync.js.
   The original adapter and standalone JSON path remain available when mode is
   absent or set to the legacy local test mode. No secret key is used here. */
(function () {
  'use strict';
  const CS = window.CloudSync;
  if (!CS) throw new Error('cloud-sync.js must load before v3-cloud.js');
  const oldEnabled = CS.enabled.bind(CS), oldStore = CS.store.bind(CS), oldUrl = CS.participantUrl.bind(CS);
  let instance;
  const isV3 = () => !!(window.FLATFORM_CLOUD && window.FLATFORM_CLOUD.mode === 'v3');
  const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const random = () => crypto.randomUUID();
  const error = (message, flags) => Object.assign(new Error(message), flags || {});

  // Only the 1B, pretest and posttest profile can currently be published to V3.
  // The other stages carry gated hint/solution assets in the legacy package.
  function safePackage(pkg) {
    const assigned = Object.entries(pkg.stages || {}).filter(([, st]) => st && st.assigned).map(([key]) => key);
    if (!assigned.length || assigned.some(key => !['pretest', 's1b', 'posttest'].includes(key))) {
      throw new Error('V3 cloud publishing currently supports Task 1B and optional pre/post tests only. Use standalone JSON for other stages until asset release rules are implemented.');
    }
    const out = CS.minimizePackage(pkg), answerKey = {};
    out.stages = Object.fromEntries(Object.entries(pkg.stages || {}).map(([key, st]) => {
      const copy = { ...st };
      answerKey[key] = { assigned:!!st.assigned, build:st.build || null, tray:(st.tray || []).map((item, i) => ({
        publicId:'p' + (i + 1), originalId:item.id, role:item.role || null,
        garmentId:item.garmentId || null, assetIndex:item.assetIndex ?? null, from:item.from || null
      })) };
      if (copy.tray) copy.tray = copy.tray.map((item, i) => ({
        id:'p' + (i + 1), img:item.img, shape:item.shape, label:'Panel ' + (i + 1),
        ...(item.natW > 0 && item.natH > 0 ? { natW: item.natW, natH: item.natH } : {})
      }));
      delete copy.individualPanelTray;
      delete copy.build;
      if (copy.garment) {
        copy.garment = { ...copy.garment };
        for (const k of ['solutionImagePng','solutionImagePngName','fullArrangementSvg','fullArrangementPng',
          'fullArrangementPdf','fullArrangementPdfName','halfArrangementSvg','halfArrangementSvgName',
          'arrangementScaffold','markedSets']) delete copy.garment[k];
      }
      return [key, copy];
    }));
    return { participantPackage:out, answerKey };
  }
  function rehydratePackage(pkg, answerKey) {
    if (!answerKey) return pkg;
    return { ...pkg, stages:Object.fromEntries(Object.entries(pkg.stages || {}).map(([key, stage]) => {
      const secret = answerKey[key] || {}, lookup = new Map((secret.tray || []).map(item => [item.publicId,item]));
      return [key, { ...stage, build:secret.build || stage.build,
        tray:(stage.tray || []).map(item => {
          const hidden=lookup.get(item.id) || {};
          return { ...item, role:hidden.role, garmentId:hidden.garmentId, assetIndex:hidden.assetIndex, from:hidden.from };
        }) }];
    })) };
  }
  function draftState(pkg) {
    const state=CS.lightState(pkg);
    for(const stage of Object.values(state.stages || {})){
      for(const key of ['assigned','cx','styleLine','placement','placementScale','build',
        'garment','tray','individualPanelTray']) delete stage[key];
    }
    for(const key of ['mode','share','consent','createdAt','version','requires','packageMode']) delete state[key];
    return state;
  }

  function makeStore(cfg) {
    const base = cfg.url.replace(/\/$/, ''), key = cfg.publicKey;
    if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)) throw new Error('Use the HTTPS URL of the intended Supabase project');
    const sessionKey = 'flatform_v3_session::' + base;
    const verifierKey = 'flatform_v3_verifier::' + base;
    let session = null;
    try { session = JSON.parse(sessionStorage.getItem(sessionKey) || 'null'); } catch (_) {}
    const saveSession = value => { session = value; value ? sessionStorage.setItem(sessionKey, JSON.stringify(value)) : sessionStorage.removeItem(sessionKey); };
    const fromAuth = data => ({ access_token:data.access_token, refresh_token:data.refresh_token,
      expires_at:Date.now() / 1000 + (data.expires_in || 3600), user:data.user || null });
    async function request(path, options = {}, authenticated = true) {
      const headers = { apikey:key, ...(options.headers || {}) };
      if (authenticated) {
        const t = await token();
        if (!t) throw error('Sign in first', { status:401 });
        headers.Authorization = 'Bearer ' + t;
      }
      const res = await fetch(base + path, { ...options, headers, cache:'no-store' });
      if (!res.ok) {
        let detail = '';
        try { const j = await res.json(); detail = j.message || j.error_description || j.error || ''; } catch (_) {}
        throw error(detail || 'Cloud request failed (' + res.status + ')', { status:res.status,
          closed:res.status === 403, conflict:res.status === 409 });
      }
      return res;
    }
    async function token() {
      if (!session) return null;
      if (session.expires_at - Date.now() / 1000 < 90) {
        try {
          const res = await request('/auth/v1/token?grant_type=refresh_token', {
            method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({refresh_token:session.refresh_token})
          }, false);
          saveSession(fromAuth(await res.json()));
        } catch (_) { saveSession(null); return null; }
      }
      return session.access_token;
    }
    async function finishOAuth() {
      const url = new URL(location.href), authCode = url.searchParams.get('code');
      if (!authCode || !sessionStorage.getItem(verifierKey)) return;
      const verifier = sessionStorage.getItem(verifierKey);
      const res = await request('/auth/v1/token?grant_type=pkce', {
        method:'POST', headers:{'Content-Type':'application/json'},
        body:JSON.stringify({auth_code:authCode, code_verifier:verifier})
      }, false);
      saveSession(fromAuth(await res.json()));
      sessionStorage.removeItem(verifierKey);
      url.searchParams.delete('code');
      history.replaceState(null, '', url.pathname + url.search + url.hash);
    }
    async function rpc(name, payload = {}) {
      await finishOAuth();
      const res = await request('/rest/v1/rpc/' + name, {
        method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(payload)
      });
      const body = await res.text();
      return body ? JSON.parse(body) : null;
    }
    async function getPackage(path) {
      const res = await request('/storage/v1/object/v3_packages/' + path.split('/').map(encodeURIComponent).join('/'));
      return res.json();
    }
    const self = {
      kind:'v3',
      async googleAvailable() {
        const settings = await (await request('/auth/v1/settings', {}, false)).json();
        return settings.external?.google === true;
      },
      async isResearcher() { return !!(await rpc('v3_is_researcher')); },
      async user() {
        await finishOAuth();
        if (!await token()) return null;
        const u = await (await request('/auth/v1/user')).json();
        return { id:u.id, email:u.email };
      },
      async signIn(email, password) {
        const res = await request('/auth/v1/token?grant_type=password', {
          method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({email,password})
        }, false);
        saveSession(fromAuth(await res.json()));
        if (!await rpc('v3_is_researcher')) { saveSession(null); throw new Error('This account is not an authorized researcher'); }
        return { signedIn:true };
      },
      async signInGoogle() {
        if (!await self.googleAvailable()) throw new Error('Google sign-in is not enabled in this development project yet. Enable the Google provider in Supabase Auth.');
        const bytes = new Uint8Array(32); crypto.getRandomValues(bytes);
        const verifier = b64url(bytes);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
        sessionStorage.setItem(verifierKey, verifier);
        const redirect = location.origin + location.pathname + location.search;
        const url = new URL(base + '/auth/v1/authorize');
        url.searchParams.set('provider', 'google');
        url.searchParams.set('redirect_to', redirect);
        url.searchParams.set('code_challenge', b64url(new Uint8Array(digest)));
        url.searchParams.set('code_challenge_method', 's256');
        location.assign(url.toString());
      },
      async signOut() { try { await request('/auth/v1/logout', {method:'POST'}); } catch (_) {} saveSession(null); },
      async publish(label, pkg, email) {
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) throw new Error('The participant needs a registered Google email address');
        const u = await self.user();
        if (!u || !await rpc('v3_is_researcher')) throw new Error('Researcher authorization required');
        const safe = safePackage(pkg), path = u.id + '/' + random() + '.json';
        await request('/storage/v1/object/v3_packages/' + path.split('/').map(encodeURIComponent).join('/'), {
          method:'POST', headers:{'Content-Type':'application/json','x-upsert':'false'}, body:JSON.stringify(safe.participantPackage)
        });
        try {
          const participant = await rpc('v3_register_participant', {p_code:label,p_email:email});
          const id = await rpc('v3_assign_task', {p_participant:participant,p_package_path:path,
            p_title:'Flat↔Form workshop',p_answer_key:safe.answerKey});
          return {code:id, package:safe.participantPackage};
        } catch (e) {
          try { await request('/storage/v1/object/v3_packages/' + path.split('/').map(encodeURIComponent).join('/'), {method:'DELETE'}); } catch (_) {}
          throw e;
        }
      },
      async join(id) {
        const r = await rpc('v3_get_assignment', {p_assignment:id});
        return {label:r.label, state:r.state, rev:r.rev, status:r.status, package:await getPackage(r.package_path)};
      },
      async pushState(id, state, rev) { return rpc('v3_save_draft', {p_assignment:id,p_state:state,p_rev:rev}); },
      async submit(id, state, rev) {
        const keyName='flatform_v3_submit::'+id;
        const key=sessionStorage.getItem(keyName) || random();
        sessionStorage.setItem(keyName,key);
        const result=await rpc('v3_submit', {p_assignment:id,p_state:state,p_rev:rev,p_submission_key:key});
        sessionStorage.removeItem(keyName);
        return result;
      },
      async receipt(id) { return rpc('v3_receipt', {p_assignment:id}); },
      async listSessions() { const rows = await rpc('v3_list_assignments'); return rows.map(r => ({...r,closed:r.status==='submitted'})); },
      async getState(id) {
        const r = await rpc('v3_researcher_evidence', {p_assignment:id});
        const latest = r.revisions && r.revisions[r.revisions.length - 1];
        return {state:r.status==='submitted' ? latest && latest.state : r.state, rev:r.rev,
          revisions:r.revisions, answerKey:r.answer_key, status:r.status, state_updated_at:latest && latest.submitted_at};
      },
      async fetchPackage(id) {
        const rows = await self.listSessions();
        const row = rows.find(r => r.id === id);
        if (!row) throw new Error('Assignment not found');
        // Researcher owns the assignment; the server supplies the path through a scoped RPC.
        const res = await rpc('v3_researcher_package_path', {p_assignment:id});
        return getPackage(res);
      },
      async reopen(id, reason) { return rpc('v3_reopen', {p_assignment:id,p_reason:reason}); },
      async closeSession() { throw new Error('Use submission or researcher reopening in V3'); },
      async deleteSession() { throw new Error('V3 evidence is retained'); },
      subscribe(callback) {
        let stopped = false, seen = {};
        (async function poll() {
          while (!stopped) {
            try { for (const row of await self.listSessions()) {
              const key = row.rev + '|' + row.status;
              if (seen[row.id] !== key) { seen[row.id] = key; callback(row); }
            } } catch (_) {}
            await new Promise(resolve => setTimeout(resolve, 2000));
          }
        })();
        return () => { stopped = true; };
      }
    };
    return self;
  }
  CS.enabled = () => isV3() ? !!(window.FLATFORM_CLOUD.url && window.FLATFORM_CLOUD.publicKey)
    : window.FLATFORM_CLOUD?.mode === 'supabase' ? false : oldEnabled();
  CS.store = () => {
    if (window.FLATFORM_CLOUD?.mode === 'supabase') throw new Error('Legacy code-based cloud exchange is disabled in the V3 build');
    return isV3() ? (instance || (instance = makeStore(window.FLATFORM_CLOUD))) : oldStore();
  };
  CS.participantUrl = id => {
    if (!isV3()) return oldUrl(id);
    const cfg = window.FLATFORM_CLOUD;
    const url = new URL(cfg.participantUrl || 'participant-page_3.html', location.href);
    url.searchParams.set('assignment', id);
    return url.href;
  };
  CS.v3 = { safePackage, rehydratePackage, draftState };
})();
