// Run before uploading anything to GitHub:  node tools/check_secrets.mjs [folder ...]   (default: app/ docs/ supabase/)
// Fails if it finds a secret-looking key: a Supabase secret key (sb_secret_…), a JWT whose role is not "anon", a service_role value,
// or a database connection string with a password. The public (publishable / anon) key is allowed: it is meant to be in the page.
import { readdirSync, readFileSync, statSync } from 'node:fs'; import { join } from 'node:path';
const roots = process.argv.slice(2).length ? process.argv.slice(2) : ['app','docs','supabase'];
const bad = []; let scanned = 0;
function walk(d){ for(const n of readdirSync(d)){ const p = join(d,n), s = statSync(p); if(s.isDirectory()){ if(n==='node_modules'||n==='.git') continue; walk(p); } else if(s.size < 3e6 && /\.(js|mjs|html|json|md|txt|sql|sh|env|cfg|toml|yml|yaml)$/i.test(n)) scan(p); } }
function scan(p){
  scanned++; const t = readFileSync(p,'utf8');
  for(const m of t.matchAll(/sb_secret_[A-Za-z0-9_\-]{10,}/g)) bad.push([p,'Supabase SECRET key (sb_secret_…)', m[0].slice(0,14)+'…']);
  for(const m of t.matchAll(/service_role['"]?\s*[:=]\s*['"][A-Za-z0-9_\-\.]{20,}['"]/g)) bad.push([p,'a service_role value', m[0].slice(0,24)+'…']);
  for(const m of t.matchAll(/postgres(?:ql)?:\/\/[^\s'"]*:[^\s'"@]+@/g)) bad.push([p,'a database connection string with a password', m[0].slice(0,18)+'…']);
  for(const m of t.matchAll(/eyJ[A-Za-z0-9_\-]{10,}\.([A-Za-z0-9_\-]{10,})\.[A-Za-z0-9_\-]{5,}/g)){
    try{ const pay = JSON.parse(Buffer.from(m[1].replace(/-/g,'+').replace(/_/g,'/'),'base64').toString('utf8')); if(pay.role && pay.role!=='anon') bad.push([p,'a JWT with role "'+pay.role+'" (only "anon" may appear)', m[0].slice(0,12)+'…']); }catch(e){}
  }
}
roots.forEach(r=>{ try{ walk(r); }catch(e){ console.log('skipped (not found):', r); } });
if(bad.length){ console.log('FAIL — secrets found. Remove them, and rotate the key in Supabase (Project Settings → API keys):'); bad.forEach(b=>console.log('  '+b[0]+': '+b[1]+' '+b[2])); process.exit(1); }
console.log('PASS — '+scanned+' files scanned, no secret keys found.');
