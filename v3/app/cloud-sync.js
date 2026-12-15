/* cloud-sync.js — optional cloud exchange for Flat⇄Form (used by the Console and the Participant page).

   Off by default: it does nothing unless a file named cloud-config.js defines
       window.FLATFORM_CLOUD = { mode:'supabase', url:'https://<project>.supabase.co', publicKey:'<publishable (or legacy anon) key>' };
   (mode:'local' + url is a test stand-in used only by the automated tests.)
   Without that file, CloudSync.enabled() is false, no cloud UI is drawn, and both apps work exactly as before (file exchange).

   No third-party library is loaded: the Supabase calls below are plain HTTPS requests to the documented REST endpoints, sent with the
   PUBLIC key only. A secret / service_role key must never be put in cloud-config.js or anywhere in these files (tools/check_secrets.mjs checks).

   What leaves the device is listed in docs/DATA_FLOW.md. In short:
     • publish — the task package (garment images, tray, researcher's task settings) is uploaded ONCE, with the participant's identity reduced
                 to the participant CODE (name / e-mail / phone / detail are removed first).
     • state   — the participant page then sends the "light state" (progress, answers, free-text notes, arrangement, event log, timestamps;
                 tens of KB) whenever it changes. Attached files are NOT sent (their names are not sent either).
   Conflicts: every session has a revision number. A page may only save on top of the revision it last saw; joining from another device
   takes over (revision+1), after which the older page's saves are refused (it pauses) instead of silently overwriting newer work.
*/
(function(){
  'use strict';
  const HEAVY_STAGE_KEYS = ['garment','tray','individualPanelTray'];
  const sleep = ms => new Promise(r=>setTimeout(r,ms));

  // ── pure helpers (also unit-tested) ───────────────────────────────────────────────────────────
  // Identity minimisation: only id/code survive; the display name becomes the code. Shallow copy (the package can be ~19 MB).
  function minimizeParticipant(p){ if(!p) return p; const code = p.code || p.id; return { id:code, code, name:code }; }
  function minimizePackage(pkg){ const out = Object.assign({}, pkg); out.participant = minimizeParticipant(pkg.participant); return out; }
  // The part of a package that changes while a participant works. Heavy static parts are left out; uploaded files keep type/size/time
  // but neither bytes nor file NAME (names can identify people); identity is reduced to the code.
  function lightState(pkg){
    const out = {};
    Object.keys(pkg).forEach(k=>{ if(k!=='stages') out[k]=pkg[k]; });
    out.participant = minimizeParticipant(pkg.participant);
    out.stages = {};
    Object.keys(pkg.stages||{}).forEach(sk=>{
      const st = pkg.stages[sk], o = {};
      Object.keys(st).forEach(k=>{ if(HEAVY_STAGE_KEYS.indexOf(k)<0) o[k]=st[k]; });
      if(o.response && Array.isArray(o.response.uploads)){
        o.response = Object.assign({}, o.response, { uploads: o.response.uploads.map(u=>({ name:'(attached file — not stored in the cloud)', type:u.type, size:u.size, at:u.at, dataUrl:null, omittedFromCloud:true })) });
      }
      out.stages[sk] = o;
    });
    return JSON.parse(JSON.stringify(out));   // a detached snapshot: later edits cannot change what is sent
  }
  // Inverse: the full package = the published package overlaid with the latest light state.
  function reconstruct(basePkg, state){
    const out = Object.assign({}, basePkg, state);
    out.stages = {};
    const keys = {}; Object.keys(basePkg.stages||{}).forEach(k=>keys[k]=1); Object.keys((state&&state.stages)||{}).forEach(k=>keys[k]=1);
    Object.keys(keys).forEach(sk=>{ out.stages[sk] = Object.assign({}, (basePkg.stages||{})[sk], ((state&&state.stages)||{})[sk]); });
    return out;
  }
  // 12 characters from a 32-letter alphabet without look-alikes (60 bits): the join code is the only key to a session.
  function newCode(){
    const A='ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b=new Uint8Array(12); crypto.getRandomValues(b);
    return Array.prototype.map.call(b, x=>A[x%32]).join('');
  }
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : newCode()+newCode());
  const flagged = (msg, flags) => Object.assign(new Error(msg), flags);

  // ── local stand-in (tests only): talks to tests/mock_cloud.py ─────────────────────────────────
  function makeLocal(cfg){
    const base = cfg.url.replace(/\/$/,'');
    const j = async (path, opt) => { const r = await fetch(base+path, opt); if(!r.ok) throw new Error('cloud '+r.status); return r.json(); };
    const post = (path, body) => j(path, { method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify(body) });
    const q = c => encodeURIComponent(c);
    return {
      kind:'local',
      async user(){ return { email:'local-test' }; }, async signIn(){ return { signedIn:true }; }, async signOut(){},
      async publish(label, pkg){ return post('/publish', { label, package:minimizePackage(pkg) }); },
      async join(code){ return j('/join?code='+q(code)); },
      async pushState(code, state, rev){
        const r = await post('/state?code='+q(code)+'&rev='+rev, state);
        if(r.ok) return { ok:true, rev:r.rev };
        throw flagged('save refused: '+r.reason, { conflict:r.reason==='conflict', closed:r.reason==='closed', reason:r.reason, rev:r.rev });
      },
      async listSessions(){ return j('/sessions'); },
      async getState(code){ return j('/state?code='+q(code)); },
      async fetchPackage(code){ return j('/package?code='+q(code)); },
      async closeSession(code){ return post('/close?code='+q(code), {}); },
      async deleteSession(code){ return post('/delete?code='+q(code), {}); },
      subscribe(cb){
        let stop=false; const seen={};
        (async function loop(){ while(!stop){ try{ (await j('/sessions')).forEach(r=>{ const key=r.rev+'|'+r.closed; if(seen[r.code]!==key){ seen[r.code]=key; cb(r); } }); }catch(e){} await sleep(700); } })();
        return ()=>{ stop=true; };
      }
    };
  }

  // ── Supabase over plain REST (real use) ───────────────────────────────────────────────────────
  // Needs the project set up with supabase/schema.sql. Participants never touch tables: they call two database functions that take the
  // secret code. The researcher signs in (e-mail + password) and owns every row through row-level security.
  function makeSupabase(cfg){
    const base = cfg.url.replace(/\/$/,''), key = cfg.publicKey || cfg.anonKey, SK = 'flatform_cloud_session::'+base;
    let sess = null; try{ sess = JSON.parse(localStorage.getItem(SK)||'null'); }catch(e){}
    const keep = s => { sess = s; try{ s ? localStorage.setItem(SK, JSON.stringify(s)) : localStorage.removeItem(SK); }catch(e){} };
    async function raw(path, opt){
      const o = opt||{}, headers = Object.assign({ apikey:key }, o.headers||{});
      const r = await fetch(base+path, { method:o.method||'GET', headers, body:o.body, cache:'no-store' });
      if(!r.ok){ let m=''; try{ const j=await r.clone().json(); m=j.message||j.error_description||j.msg||j.error||JSON.stringify(j); }catch(e){ m=r.statusText; } throw Object.assign(new Error(m||('HTTP '+r.status)), { status:r.status }); }
      return r;
    }
    async function token(){
      if(!sess) return null;
      if(sess.expires_at - Date.now()/1000 < 90){
        try{ const r=await (await raw('/auth/v1/token?grant_type=refresh_token',{ method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ refresh_token:sess.refresh_token }) })).json(); keep(fromAuth(r)); }
        catch(e){ keep(null); return null; }
      }
      return sess.access_token;
    }
    const fromAuth = r => ({ access_token:r.access_token, refresh_token:r.refresh_token, expires_at: Math.floor(Date.now()/1000) + (r.expires_in||3600), user:r.user && { id:r.user.id, email:r.user.email } });
    const authed = async (path, opt) => { const t = await token(); if(!t) throw new Error('Sign in first'); return raw(path, Object.assign({}, opt, { headers:Object.assign({ Authorization:'Bearer '+t }, (opt&&opt.headers)||{}) })); };
    const json = async r => { const t = await r.text(); return t ? JSON.parse(t) : null; };
    const rpc = async (fn, args) => json(await raw('/rest/v1/rpc/'+fn, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(args) }));   // anonymous (public key only)
    const pubUrl = path => base+'/storage/v1/object/public/packages/'+path.split('/').map(encodeURIComponent).join('/');
    const getJson = async url => { const r = await fetch(url, { cache:'no-store' }); if(!r.ok) throw new Error('package download failed ('+r.status+')'); return r.json(); };
    const self = {
      kind:'supabase',
      async user(){ if(!sess) return null; try{ const u = await json(await authed('/auth/v1/user')); return u ? { email:u.email, id:u.id } : null; }catch(e){ if(e.status===401||e.status===403){ keep(null); return null; } throw e; } },
      async signIn(email, password){ const r = await json(await raw('/auth/v1/token?grant_type=password', { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify({ email, password }) })); keep(fromAuth(r)); return { signedIn:true }; },
      async signOut(){ try{ await authed('/auth/v1/logout',{ method:'POST' }); }catch(e){} keep(null); },
      async publish(label, pkg){
        if(!(await self.user())) throw new Error('Sign in first');
        const code = newCode(), path = code+'/'+uuid()+'.json';
        await authed('/storage/v1/object/packages/'+path.split('/').map(encodeURIComponent).join('/'), { method:'POST', headers:{'Content-Type':'application/json','x-upsert':'false'}, body:JSON.stringify(minimizePackage(pkg)) });
        try{ await authed('/rest/v1/sessions', { method:'POST', headers:{'Content-Type':'application/json','Prefer':'return=minimal'}, body:JSON.stringify({ code, label, package_path:path }) }); }
        catch(e){ try{ await authed('/storage/v1/object/packages/'+path.split('/').map(encodeURIComponent).join('/'), { method:'DELETE' }); }catch(_){} throw e; }
        return { code };
      },
      async join(code){
        const r = await rpc('join_session', { p_code:code });
        if(!r || !r.package_path) throw new Error('That code is not recognised (or the session was closed).');
        return { label:r.label, state:r.state, rev:r.rev, package: await getJson(pubUrl(r.package_path)) };
      },
      async pushState(code, state, rev){
        const r = await rpc('push_state', { p_code:code, p_state:state, p_rev:rev });
        if(r && r.ok) return { ok:true, rev:r.rev };
        throw flagged('save refused: '+(r&&r.reason), { conflict:!!r && r.reason==='conflict', closed:!!r && r.reason==='closed', reason:r&&r.reason, rev:r&&r.rev });
      },
      async listSessions(){ return json(await authed('/rest/v1/sessions?select=code,label,state_updated_at,rev,closed,created_at&order=created_at.desc')); },
      async getState(code){ const rows = await json(await authed('/rest/v1/sessions?select=state,rev,state_updated_at&code=eq.'+encodeURIComponent(code))); return rows && rows[0] || null; },
      async fetchPackage(code){ const rows = await json(await authed('/rest/v1/sessions?select=package_path&code=eq.'+encodeURIComponent(code))); if(!rows||!rows[0]) throw new Error('unknown session'); return getJson(pubUrl(rows[0].package_path)); },
      async closeSession(code){ await authed('/rest/v1/sessions?code=eq.'+encodeURIComponent(code), { method:'PATCH', headers:{'Content-Type':'application/json','Prefer':'return=minimal'}, body:JSON.stringify({ closed:true }) }); return { ok:true }; },
      async deleteSession(code){
        const rows = await json(await authed('/rest/v1/sessions?select=package_path&code=eq.'+encodeURIComponent(code)));
        if(rows && rows[0]) await authed('/storage/v1/object/packages/'+rows[0].package_path.split('/').map(encodeURIComponent).join('/'), { method:'DELETE' });
        await authed('/rest/v1/sessions?code=eq.'+encodeURIComponent(code), { method:'DELETE', headers:{'Prefer':'return=minimal'} });
        return { ok:true };
      },
      // for cloud-check.html only: raw anonymous calls (public key, no sign-in) used to prove what a participant can NOT do
      async _path(code){ const rows = await json(await authed('/rest/v1/sessions?select=package_path&code=eq.'+encodeURIComponent(code))); return rows&&rows[0]&&rows[0].package_path; },
      _anon:{ rpc, raw, pubUrl },
      subscribe(cb){   // the researcher's live view: a light poll every 2 s (rows carry only code / label / rev / flags; state is fetched when rev changes)
        let stop=false; const last={};
        (async function poll(){ while(!stop){ try{ (await self.listSessions()).forEach(r=>{ const k=r.rev+'|'+r.closed; if(last[r.code]!==k){ last[r.code]=k; cb(r); } }); }catch(e){} await sleep(2000); } })();
        return ()=>{ stop=true; };
      }
    };
    return self;
  }

  let _store = null;
  const CloudSync = {
    enabled(){ const c=window.FLATFORM_CLOUD; return !!(c && c.url && (c.mode==='local' || (c.mode==='supabase' && (c.publicKey||c.anonKey)))); },
    store(){ if(!CloudSync.enabled()) throw new Error('Cloud is not configured'); if(!_store) _store = window.FLATFORM_CLOUD.mode==='local' ? makeLocal(window.FLATFORM_CLOUD) : makeSupabase(window.FLATFORM_CLOUD); return _store; },
    participantUrl(code){ const c=window.FLATFORM_CLOUD||{}; const base=c.participantUrl || new URL('participant-page_3.html', location.href).href; return base.split('?')[0]+'?code='+encodeURIComponent(code); },
    lightState, reconstruct, newCode, minimizePackage, minimizeParticipant
  };
  window.CloudSync = CloudSync;
})();
