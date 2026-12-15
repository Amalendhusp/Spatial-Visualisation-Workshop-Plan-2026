import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

const base='https://dev-example.supabase.co';
const uid='11111111-1111-4111-8111-111111111111';
const assignment='22222222-2222-4222-8222-222222222222';
const participant='33333333-3333-4333-8333-333333333333';
const db={ status:'draft', rev:0, state:null, revisions:[], path:null, package:null, answerKey:null };
const response=(data,status=200)=>({ok:status<400,status,statusText:status===403?'Forbidden':'',
  async json(){return data;},async text(){return JSON.stringify(data);}});
function api(url,options={}) {
  const path=new URL(url).pathname, role=(options.headers?.Authorization||'').replace('Bearer ', '');
  const body=options.body ? JSON.parse(options.body) : {};
  if(path==='/auth/v1/token') return response({access_token:'researcher',refresh_token:'refresh',expires_in:3600,user:{id:uid,email:'researcher@example.test'}});
  if(path==='/auth/v1/user') return response({id:role==='researcher'?uid:participant,email:role==='researcher'?'researcher@example.test':'participant@example.test'});
  if(path.startsWith('/storage/v1/object/v3_packages/')) {
    if(options.method==='POST') {assert.equal(role,'researcher'); db.package=body; db.path=path.split('/v3_packages/')[1]; return response({});}
    if(options.method==='DELETE') {assert.equal(role,'researcher'); db.package=null; return response({});}
    return role==='researcher'||(role==='participant'&&db.status!=='submitted') ? response(db.package) : response({message:'Forbidden'},403);
  }
  const fn=path.split('/').pop();
  if(fn==='v3_is_researcher') return response(role==='researcher');
  if(fn==='v3_register_participant') {assert.equal(role,'researcher');assert.equal(body.p_email,'participant@example.test');return response(participant);}
  if(fn==='v3_assign_task') {assert.equal(role,'researcher');db.answerKey=body.p_answer_key;return response(assignment);}
  if(fn==='v3_get_assignment') return role==='participant'&&db.status!=='submitted' ? response({label:'P01',state:db.state,rev:db.rev,package_path:db.path,status:db.status}) : response({message:'Assignment unavailable'},403);
  if(fn==='v3_save_draft') {
    if(role!=='participant'||db.status==='submitted'||body.p_rev!==db.rev) return response({message:'Draft unavailable'},403);
    db.state=body.p_state; db.rev++; return response({ok:true,rev:db.rev});
  }
  if(fn==='v3_submit') {
    if(role!=='participant'||db.status==='submitted'||body.p_rev!==db.rev) return response({message:'Submission unavailable'},403);
    db.revisions.push({revision:db.revisions.length+1,state:body.p_state});db.state=null;db.status='submitted';db.rev++;
    return response({ok:true,revision:db.revisions.length,rev:db.rev});
  }
  if(fn==='v3_researcher_evidence') return role==='researcher' ? response({status:db.status,rev:db.rev,state:db.state,revisions:db.revisions,answer_key:db.answerKey}) : response({message:'Forbidden'},403);
  if(fn==='v3_researcher_package_path') return role==='researcher' ? response(db.path) : response({message:'Forbidden'},403);
  if(fn==='v3_reopen') {if(role!=='researcher'||db.status!=='submitted')return response({message:'Forbidden'},403);db.status='reopened';db.state={...db.revisions.at(-1).state,progress:{workshopFinalized:false}};db.rev++;return response({ok:true,rev:db.rev});}
  if(fn==='v3_list_assignments') return role==='researcher' ? response([{id:assignment,code:assignment,label:'P01',status:db.status,rev:db.rev}]) : response({message:'Forbidden'},403);
  throw Error('Unexpected API '+path);
}
function browser(role) {
  const map=new Map();
  if(role) map.set('flatform_v3_session::'+base,JSON.stringify({access_token:role,refresh_token:'refresh',expires_at:Date.now()/1000+3000}));
  const storage={getItem:k=>map.get(k)||null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const window={FLATFORM_CLOUD:{mode:'v3',url:base,publicKey:'sb_publishable_test',participantUrl:'https://app.example.test/participant-page_3.html'}};
  const context=createContext({window,crypto:webcrypto,btoa,TextEncoder,sessionStorage:storage,localStorage:storage,
    location:{href:'https://app.example.test/participant-page_3.html',origin:'https://app.example.test',pathname:'/participant-page_3.html',search:'',assign(){}},
    history:{replaceState(){}},fetch:async(...args)=>api(...args),URL,setTimeout,console});
  for(const name of ['cloud-sync.js','v3-cloud.js']) runInContext(readFileSync(new URL('../app/'+name,import.meta.url),'utf8'),context);
  return window.CloudSync;
}
const researcher=browser();
assert.equal(researcher.enabled(),true);
const pkg={schemaVersion:6,participant:{id:'P01',code:'P01',name:'Synthetic Person',email:'participant@example.test'},
  stages:{s1b:{assigned:true,garment:{name:'Garment',solutionImagePng:'private-solution'},
    tray:[{id:'pn0',role:'target',garmentId:'G1',img:'data:image/png;base64,AA',label:'Target panel'},
      {id:'pn1',role:'distractor',garmentId:'G2',img:'data:image/png;base64,BB',label:'Other panel'}],
    build:{lookalikesExcluded:[{assetIndex:1}]}}}};
const clean=researcher.v3.safePackage(pkg);
assert.deepEqual(clean.participantPackage.stages.s1b.tray.map(x=>x.id),['p1','p2']);
assert.equal(clean.participantPackage.participant.name,'P01');
assert.equal(JSON.stringify(clean.participantPackage).includes('target'),false);
assert.equal(JSON.stringify(clean.participantPackage).includes('private-solution'),false);
assert.equal(clean.answerKey.s1b.tray[0].role,'target');
assert.equal(researcher.v3.rehydratePackage(clean.participantPackage,clean.answerKey).stages.s1b.tray[0].role,'target');
const dynamic=researcher.v3.draftState(clean.participantPackage);
assert.equal(dynamic.schemaVersion,6);
assert.equal('tray' in dynamic.stages.s1b,false);
assert.equal('garment' in dynamic.stages.s1b,false);
assert.equal('assigned' in dynamic.stages.s1b,false);
assert.throws(()=>researcher.v3.safePackage({stages:{s2:{assigned:true}}}),/Task 1B/);
await researcher.store().signIn('researcher@example.test','synthetic-password');
const made=await researcher.store().publish('P01',pkg,'participant@example.test');
assert.equal(made.code,assignment);
assert.equal(db.answerKey.s1b.tray[1].role,'distractor');
const p=browser('participant');
const joined=await p.store().join(assignment);
assert.equal(joined.package.stages.s1b.tray[0].id,'p1');
const saved=await p.store().pushState(assignment,{progress:{currentStage:'s1b'}},joined.rev);
assert.equal(saved.rev,1);
await p.store().submit(assignment,{progress:{workshopFinalized:true}},saved.rev);
assert.equal(db.revisions.length,1);
await assert.rejects(()=>p.store().join(assignment),/Assignment unavailable/);
await assert.rejects(()=>p.store().pushState(assignment,{},db.rev),/Draft unavailable/);
await assert.rejects(()=>p.store().fetchPackage(assignment),/Forbidden/);
const evidence=await researcher.store().getState(assignment);
assert.equal(evidence.revisions.length,1);
await researcher.store().reopen(assignment,'Synthetic correction');
assert.equal((await p.store().join(assignment)).status,'reopened');
assert.equal(db.revisions.length,1);
console.log('PASS: package sanitization, researcher assignment, draft, submission lock, researcher evidence, reopening');
