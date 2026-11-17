import pg from 'pg';
import { createHmac, randomUUID, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { evaluateEvidence } from '../lib/evaluator.mjs';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2, ssl: { rejectUnauthorized: true } });
const roles = ['admin', 'inspector', 'reviewer', 'viewer'];
const json = (res, code, value) => res.status(code).json(value);
const hash = (password, salt = randomBytes(16).toString('hex')) => `${salt}:${scryptSync(password, salt, 64).toString('hex')}`;
const verify = (password, saved) => { try { const [salt, digest] = saved.split(':'); const a = Buffer.from(digest, 'hex'), b = scryptSync(password, salt, 64); return a.length === b.length && timingSafeEqual(a, b); } catch { return false; } };
const sign = v => createHmac('sha256', process.env.SESSION_SECRET).update(v).digest('base64url');
function token(user) { const value = Buffer.from(JSON.stringify({ id:user.id, version:sign(user.password_hash), exp:Date.now()+8*3600000 })).toString('base64url'); return `${value}.${sign(value)}`; }
async function authenticate(req) {
  const value = (req.headers.cookie || '').split(';').map(s=>s.trim()).find(s=>s.startsWith('mine_session='))?.slice(13);
  if (!value) return null;
  const [body, mac] = value.split('.'); if (!body || !mac) return null;
  const expected = Buffer.from(sign(body)), actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try { const payload=JSON.parse(Buffer.from(body,'base64url')); if (!Number.isFinite(payload.exp) || payload.exp < Date.now()) return null; const r=await pool.query('SELECT id,email,role,password_hash FROM users WHERE id=$1',[payload.id]); const u=r.rows[0]; if(!u || payload.version!==sign(u.password_hash))return null; return {id:u.id,email:u.email,role:u.role}; } catch { return null; }
}
const audit = (client, user, event, type, id, details={}) => client.query('INSERT INTO audit_events(id,actor_id,event_type,entity_type,entity_id,details) VALUES($1,$2,$3,$4,$5,$6)',[randomUUID(),user.id,event,type,String(id),JSON.stringify(details)]);
function permitted(user, allowed) { if (!user || !allowed.includes(user.role)) throw Object.assign(new Error('You do not have permission for this action.'),{status:403}); }

export default async function handler(req,res) {
  res.setHeader('Cache-Control','no-store'); res.setHeader('X-Content-Type-Options','nosniff');
  if (!process.env.DATABASE_URL || !process.env.SESSION_SECRET) return json(res,503,{error:'Server setup is incomplete.'});
  if (req.method !== 'GET' && req.headers.origin && new URL(req.headers.origin).host !== (req.headers['x-forwarded-host'] || req.headers.host)) return json(res,403,{error:'Invalid request origin.'});
  const action = String(req.query.action || ''); const b = typeof req.body === 'object' && req.body ? req.body : {};
  try {
    if (action === 'login' && req.method === 'POST') {
      const ip=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0].trim(); const fingerprint=createHmac('sha256',process.env.SESSION_SECRET).update(ip).digest('hex');
      const attempts=await pool.query("SELECT count(*)::int AS n FROM audit_events WHERE event_type='login.failed' AND entity_id=$1 AND occurred_at > now() - interval '15 minutes'",[fingerprint]);
      if (attempts.rows[0].n >= 10) return json(res,429,{error:'Too many sign-in attempts. Try again in 15 minutes.'});
      const r=await pool.query('SELECT id,email,role,password_hash FROM users WHERE lower(email)=lower($1)',[String(b.email||'').trim()]);
      if (!r.rows[0] || !verify(String(b.password||''),r.rows[0].password_hash)) { await pool.query("INSERT INTO audit_events(id,event_type,entity_type,entity_id) VALUES($1,'login.failed','session',$2)",[randomUUID(),fingerprint]); return json(res,401,{error:'Invalid email or password.'}); }
      const u=r.rows[0]; res.setHeader('Set-Cookie',`mine_session=${token(u)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=28800`); return json(res,200,{user:{id:u.id,email:u.email,role:u.role}});
    }
    if (action === 'logout' && req.method === 'POST') { res.setHeader('Set-Cookie','mine_session=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0'); return json(res,200,{ok:true}); }
    const user=await authenticate(req); if (!user) return json(res,401,{error:'Please sign in.'});
    if (action === 'me' && req.method === 'GET') return json(res,200,{user});
    if (action === 'password' && req.method === 'POST') {
      const old=String(b.current||''), next=String(b.next||''); if(next.length<12||next.length>256) throw Object.assign(new Error('Use a new password of at least 12 characters.'),{status:400});
      const client=await pool.connect(); try { await client.query('BEGIN'); const r=await client.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE',[user.id]); if(!r.rows[0] || !verify(old,r.rows[0].password_hash)) throw Object.assign(new Error('Current password is incorrect.'),{status:400}); await client.query('UPDATE users SET password_hash=$1 WHERE id=$2',[hash(next),user.id]); await audit(client,user,'password.changed','user',user.id); await client.query('COMMIT'); } catch(e){await client.query('ROLLBACK');throw e;} finally{client.release();} return json(res,200,{ok:true});
    }
    if (action === 'dashboard' && req.method === 'GET') {
      const [rules,evidence,findings,auditLog]=await Promise.all([
        pool.query('SELECT * FROM rules WHERE active=true ORDER BY id'),
        pool.query('SELECT * FROM evidence ORDER BY created_at DESC LIMIT 100'),
        pool.query('SELECT f.*,e.metric,e.value,e.unit,e.scope,e.source,r.title,r.reference,r.source_url FROM findings f JOIN evidence e ON e.id=f.evidence_id JOIN rules r ON r.id=f.rule_id ORDER BY f.created_at DESC LIMIT 100'),
        pool.query('SELECT event_type,entity_type,entity_id,details,occurred_at FROM audit_events ORDER BY occurred_at DESC LIMIT 100')]);
      return json(res,200,{user,rules:rules.rows,evidence:evidence.rows,findings:findings.rows,audit:auditLog.rows});
    }
    if (action === 'evidence' && req.method === 'POST') {
      permitted(user,['admin','inspector']); const source=String(b.source||'').trim().slice(0,300); if (!source) throw Object.assign(new Error('Enter the inspection source.'),{status:400});
      const ev={id:randomUUID(),metric:String(b.metric||''),scope:String(b.scope||''),unit:'%',value:b.value,observedAt:String(b.observedAt||'')};
      const rules=(await pool.query('SELECT * FROM rules WHERE active=true')).rows.map(r=>({...r,threshold:Number(r.threshold)})); let results; try { results=evaluateEvidence(ev,rules); } catch(e) { throw Object.assign(e,{status:400}); }
      if (!results.length) throw Object.assign(new Error('No rule matches this metric and location. Select a supported check.'),{status:400});
      const client=await pool.connect(); try { await client.query('BEGIN'); await client.query('INSERT INTO evidence(id,metric,scope,value,unit,observed_at,source,created_by) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[ev.id,ev.metric,ev.scope,Number(ev.value),ev.unit,ev.observedAt,source,user.id]);
        for (const f of results) { const rule=rules.find(r=>r.id===f.ruleId); await client.query('INSERT INTO findings(id,evidence_id,rule_id,rule_version,outcome,explanation) VALUES($1,$2,$3,$4,$5,$6)',[f.id,ev.id,f.ruleId,rule.version,f.outcome,f.explanation]); }
        await audit(client,user,'evidence.recorded','evidence',ev.id,{findings:results.length}); await client.query('COMMIT'); } catch(e){await client.query('ROLLBACK');throw e;} finally{client.release();}
      return json(res,201,{evidence:ev,findings:results});
    }
    if (action === 'review' && req.method === 'POST') {
      permitted(user,['admin','reviewer']); const decision=String(b.decision||''),reason=String(b.reason||'').trim().slice(0,1000); if (!['approved','rejected'].includes(decision)||!reason) throw Object.assign(new Error('Select a decision and enter a reason.'),{status:400});
      const client=await pool.connect(); try { await client.query('BEGIN'); const updated=await client.query("UPDATE findings SET state=$1 WHERE id=$2 AND state='pending_review' RETURNING id",[decision,b.id]); if(!updated.rowCount) throw Object.assign(new Error('Finding not found or already reviewed.'),{status:409}); await client.query('INSERT INTO decisions(id,finding_id,reviewer_id,decision,reason) VALUES($1,$2,$3,$4,$5)',[randomUUID(),b.id,user.id,decision,reason]); await audit(client,user,'finding.reviewed','finding',b.id,{decision,reason}); await client.query('COMMIT'); } catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();} return json(res,200,{ok:true});
    }
    if (action === 'users' && req.method === 'POST') {
      permitted(user,['admin']); const email=String(b.email||'').trim().toLowerCase(), password=String(b.password||''),role=String(b.role||''); if (!email.includes('@')||password.length<12||!roles.includes(role)) throw Object.assign(new Error('Provide an email, a password of at least 12 characters, and a valid role.'),{status:400});
      const id=randomUUID(),client=await pool.connect(); try{await client.query('BEGIN');await client.query('INSERT INTO users(id,email,password_hash,role) VALUES($1,$2,$3,$4)',[id,email,hash(password),role]);await audit(client,user,'user.created','user',id,{role});await client.query('COMMIT');}catch(e){await client.query('ROLLBACK');throw e;}finally{client.release();} return json(res,201,{ok:true});
    }
    if (action === 'chat' && req.method === 'POST') {
      const question=String(b.message||'').trim().slice(0,2000); if(!question) throw Object.assign(new Error('Enter a question.'),{status:400}); if (!process.env.GROQ_API_KEY) return json(res,503,{error:'AI provider is not configured.'});
      const [rules,findings]=await Promise.all([pool.query('SELECT id,title,reference,source_url FROM rules WHERE active=true'),pool.query('SELECT f.id,f.outcome,f.state,f.explanation,r.id AS rule_id,r.reference FROM findings f JOIN rules r ON r.id=f.rule_id ORDER BY f.created_at DESC LIMIT 30')]);
      const context=JSON.stringify({rules:rules.rows,findings:findings.rows}); const response=await fetch('https://api.groq.com/openai/v1/chat/completions',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${process.env.GROQ_API_KEY}`},body:JSON.stringify({model:'openai/gpt-oss-20b',reasoning_effort:'low',messages:[{role:'system',content:'You are a mine compliance assistant. Answer using only the supplied rule and finding records. Cite rule IDs or finding IDs for factual claims. Do not invent requirements, readings, decisions or links. If records are insufficient, say so. This is a human review aid, not an authoritative compliance decision. Do not claim to take actions. Data: '+context},{role:'user',content:question}],temperature:0.1,max_completion_tokens:2048}),signal:AbortSignal.timeout(25000)});
      if(!response.ok) return json(res,502,{error:'The AI provider could not answer. Check the provider key and model.'}); const body=await response.json(); let reply=body.choices?.[0]?.message?.content || 'No response returned.'; const normalized=reply.replace(/[\u2010-\u2015\u2212]/g,'-'); const known=new Set(rules.rows.map(r=>r.id)); const cited=[...new Set(normalized.match(/\bCMR-\d+-[A-Z0-9-]+\b/g)||[])]; const invalid=cited.filter(id=>!known.has(id)); const mentioned=findings.rows.filter(f=>normalized.includes(f.id)); const hasGrounding=cited.some(id=>known.has(id)) || mentioned.length>0; const statusConflict=mentioned.length===1 && mentioned[0].state!=='pending_review' && /\b(pending|awaiting)\b/i.test(normalized); let note='Citation check found a matching record ID; it does not verify every claim. Human review is required.'; if(invalid.length||!hasGrounding||statusConflict){note='The automated check detected missing, unknown, or conflicting references. The generated answer was withheld; review the records directly.'; reply=mentioned.length ? mentioned.map(f=>`Finding ${f.id}: ${f.explanation} Recorded review status: ${f.state.replaceAll('_',' ')}. Rule: ${f.rule_id}.`).join('\n') : 'I cannot verify an answer from the available records. Open the rules library or review queue for the source details.';} return json(res,200,{reply,references:rules.rows.filter(r=>cited.includes(r.id)||mentioned.some(f=>f.rule_id===r.id)).map(r=>({id:r.id,reference:r.reference,url:r.source_url})),note});
    }
    return json(res,404,{error:'Endpoint not found.'});
  } catch(e) { console.error('request failed',e.code||e.message); return json(res,e.status||500,{error:e.status?e.message:'The request could not be completed.'}); }
}
