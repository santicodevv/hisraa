import { test } from 'node:test';

import assert from 'node:assert/strict';

import { parseEnv, validatePair, validateHostedPair } from './validate-environments.mjs';



function config(env) {

  const prefix = `hisraa-${env}`;

  const domain = env === 'staging' ? 'staging.school.test' : 'school.test';

  const db = prefix.replaceAll('-', '_');

  const key = value => Buffer.from(Array.from({length:32},(_,i)=>i+value)).toString('base64');

  const n = env === 'staging' ? 1 : 50;

  return {

    API_IMAGE:`registry.test/api@sha256:${'a'.repeat(64)}`, WEB_IMAGE:`registry.test/web@sha256:${'b'.repeat(64)}`, WEB_BIND_PORT:env==='staging'?'3100':'3000',
    Deployment__Environment: env, DEPLOYMENT_ENVIRONMENT: env,

    Deployment__ResourcePrefix: prefix, DEPLOYMENT_RESOURCE_PREFIX: prefix,

    Deployment__BaseDomain: domain, Tenancy__BaseDomain: domain, Invitations__BaseDomain: domain, APP_BASE_DOMAIN: domain,

    ASPNETCORE_ENVIRONMENT: env === 'staging' ? 'Staging' : 'Production',

    ConnectionStrings__DefaultConnection: `Host=${prefix}-postgres;Database=${db};Username=${db}_app;Password=password-${env};SSL Mode=VerifyFull`,

    Authentication__Tokens__Issuer: `https://${domain}`, Authentication__Tokens__Audience:`${prefix}-api`,

    FileStorage__BucketName:`${prefix}-private-files`, FileStorage__ServiceUrl:'https://storage.school.test',

    Database__AutoMigrateOnStartup:'false', Database__SeedDevelopmentData:'false',

    SESSION_COOKIE_SECURE:'true', Authentication__Tokens__EnforceMfaForPrivilegedRoles:'true',

    DEPLOYMENT_REDIS_HOST:`${prefix}-redis`, Invitations__Provider:'Resend', Invitations__FromAddress:`noreply@${domain}`, Invitations__Scheme:'https', REDIS_URL:`rediss://default:redis-${env}@${prefix}-redis:6380/0`, API_BASE_URL:`http://${prefix}-api:8080`,

    SESSION_ENCRYPTION_KEY:key(n), Authentication__Tokens__SigningKey:key(n+1),

    Invitations__SigningKey:`${env}-invitation-secret-at-least-thirty-two-chars`,

    FileStorage__AccessKey:`${env}-access`, FileStorage__SecretKey:`${env}-secret`, Invitations__ResendApiKey:`${env}-email`,

    Invitations__RestrictRecipients:'true', Invitations__AllowedRecipients__0:'qa@school.test'

  };

}

test('acepta recursos aislados con configuración coherente', () => assert.deepEqual(validatePair(config('staging'),config('production')),[]));

test('rechaza copia completa de producción en staging',()=> assert.ok(validatePair(config('production'),config('production')).length));

for (const key of ['SESSION_ENCRYPTION_KEY','Authentication__Tokens__SigningKey','Invitations__SigningKey','FileStorage__AccessKey','FileStorage__SecretKey','Invitations__ResendApiKey','REDIS_URL','ConnectionStrings__DefaultConnection','FileStorage__BucketName','APP_BASE_DOMAIN']) {

  test(`rechaza recurso o secreto compartido: ${key}`,()=>{

    const a=config('staging'), b=config('production'); a[key]=b[key];

    assert.ok(validatePair(a,b).length);

  });

}

test('rechaza staging sin restricción de correo y secretos de ejemplo',()=>{

  const a=config('staging'); a.Invitations__RestrictRecipients='false'; a.SESSION_ENCRYPTION_KEY='CHANGE_ME';

  const errors=validatePair(a,config('production')); assert.ok(errors.length>=2); assert.ok(!errors.join().includes('password-staging'));

});

test('rechaza protocolos inseguros, cookies y migración automática',()=>{

  for(const [key,value] of Object.entries({REDIS_URL:'redis://localhost',SESSION_COOKIE_SECURE:'false',Database__AutoMigrateOnStartup:'true'})){

    const a=config('staging'); a[key]=value; assert.ok(validatePair(a,config('production')).length);

  }

});

test('parser acepta valores con igual y rechaza duplicados sin revelar contenido',()=>{

  assert.equal(parseEnv('KEY=abc==\n# note\n').KEY,'abc==');

  assert.throws(()=>parseEnv('KEY=secret\nKEY=secret2'),/duplicada/);

});



test('rechaza PostgreSQL sin verificacion TLS y Redis con host distinto del declarado',()=>{

 const a=config('staging'); a.ConnectionStrings__DefaultConnection=a.ConnectionStrings__DefaultConnection.replace('VerifyFull','Require'); a.DEPLOYMENT_REDIS_HOST='otro-host'; const errors=validatePair(a,config('production')); assert.ok(errors.some(x=>x.includes('TLS completo'))); assert.ok(errors.some(x=>x.includes('Redis')));

});


test('rechaza todos los campos obligatorios omitidos',()=>{
 for(const key of ['FileStorage__AccessKey','FileStorage__SecretKey','Invitations__ResendApiKey','Invitations__Provider','Invitations__FromAddress']) { const a=config('staging'); delete a[key]; assert.ok(validatePair(a,config('production')).some(x=>x.includes(`falta ${key}`))); }
});
test('rechaza API pública parecida y expansiones Compose',()=>{
 const a=config('staging'); a.API_BASE_URL='https://hisraa-staging-api.evil.test'; assert.ok(validatePair(a,config('production')).length);
 assert.throws(()=>parseEnv('KEY=literal$dollar'),/expansiones/);
});

test('exige digest de imagen y puertos distintos',()=>{
 for(const key of ['API_IMAGE','WEB_IMAGE']){const a=config('staging');a[key]='registry/app:latest';assert.ok(validatePair(a,config('production')).some(x=>x.includes('digest')));}
 const a=config('staging');a.WEB_BIND_PORT='3000';assert.ok(validatePair(a,config('production')).some(x=>x.includes('puertos')));
});

test('normaliza claves efectivas y rechaza cadenas PostgreSQL ambiguas',()=>{
 const a=config('staging'), b=config('production'); a.SESSION_ENCRYPTION_KEY=` ${b.SESSION_ENCRYPTION_KEY} `; assert.ok(validatePair(a,b).some(x=>x.includes('reutilizar')));
 for(const value of ['Host=a;Host=b;Database=hisraa_staging;Username=hisraa_staging_app;Password=abc;SSL Mode=VerifyFull', 'Host=a;Database=hisraa_staging;Username=hisraa_staging_app;Password="abc;def";SSL Mode=VerifyFull']){const c=config('staging');c.ConnectionStrings__DefaultConnection=value;assert.ok(validatePair(c,b).length);}
});

// --- Topología alojada: Railway (API) + Vercel (web) ---
function hosted(env) {
  const prefix = `hisraa-${env}`;
  const domain = env === 'staging' ? 'staging.hisraa.test' : 'hisraa.test';
  const db = prefix.replaceAll('-', '_');
  const n = env === 'staging' ? 1 : 50;
  const key = value => Buffer.from(Array.from({length:32},(_,i)=>i+value)).toString('base64');
  const host = `ep-${env}-123.us-east-2.aws.neon.tech`;
  const internal = `${env}-internal-api-key-with-at-least-32-chars`;
  const api = {
    DEPLOYMENT_ENVIRONMENT: env, DEPLOYMENT_RESOURCE_PREFIX: prefix, Deployment__Environment: env, Deployment__ResourcePrefix: prefix,
    Deployment__BaseDomain: domain, Deployment__InternalApiKey: internal, Tenancy__BaseDomain: domain, Invitations__BaseDomain: domain,
    ASPNETCORE_ENVIRONMENT: env === 'staging' ? 'Staging' : 'Production',
    ConnectionStrings__DefaultConnection: `Host=${host};Database=${db};Username=${db}_app;Password=app-${env};SSL Mode=VerifyFull`,
    MIGRATOR_CONNECTION_STRING: `Host=${host};Database=${db};Username=${db}_migrator;Password=mig-${env};SSL Mode=VerifyFull`,
    Authentication__Tokens__Issuer: `https://${domain}`, Authentication__Tokens__Audience: `${prefix}-api`, Authentication__Tokens__SigningKey: key(n+1),
    Authentication__Tokens__EnforceMfaForPrivilegedRoles: 'true', Database__AutoMigrateOnStartup: 'false', Database__SeedDevelopmentData: 'false',
    FileStorage__ServiceUrl: 'https://acct.r2.cloudflarestorage.test', FileStorage__BucketName: `${prefix}-private-files`,
    FileStorage__AccessKey: `${env}-access`, FileStorage__SecretKey: `${env}-secret`,
    Invitations__Provider: 'Resend', Invitations__FromAddress: `no-reply@${domain}`, Invitations__ResendApiKey: `${env}-email`,
    Invitations__SigningKey: `${env}-invitation-secret-at-least-thirty-two-chars`, Invitations__Scheme: 'https',
    Invitations__RestrictRecipients: 'true', Invitations__AllowedRecipients__0: 'qa@hisraa.test'
  };
  const web = {
    DEPLOYMENT_ENVIRONMENT: env, DEPLOYMENT_RESOURCE_PREFIX: prefix, APP_BASE_DOMAIN: domain,
    API_BASE_URL: `https://api.${domain}`, DEPLOYMENT_API_HOST: `api.${domain}`, INTERNAL_API_KEY: internal,
    REDIS_URL: `rediss://default:redis-${env}@${env}-x.upstash.test:6379`, DEPLOYMENT_REDIS_HOST: `${env}-x.upstash.test`,
    SESSION_ENCRYPTION_KEY: key(n), SESSION_COOKIE_SECURE: 'true'
  };
  return { api, web };
}
const runHosted = (s, p) => validateHostedPair(s.api, s.web, p.api, p.web);

test('alojado: acepta Railway + Vercel aislados', () => assert.deepEqual(runHosted(hosted('staging'), hosted('production')), []));

test('alojado: rechaza endpoint -pooler de Neon', () => {
  const s = hosted('staging');
  for (const key of ['ConnectionStrings__DefaultConnection', 'MIGRATOR_CONNECTION_STRING']) s.api[key] = s.api[key].replace('ep-staging-123.', 'ep-staging-123-pooler.');
  assert.ok(runHosted(s, hosted('production')).some(x => x.includes('pooler')));
});

test('alojado: exige clave interna presente, larga, igual entre API y web y distinta entre entornos', () => {
  let s = hosted('staging'); delete s.web.INTERNAL_API_KEY; assert.ok(runHosted(s, hosted('production')).some(x => x.includes('INTERNAL_API_KEY')));
  s = hosted('staging'); s.api.Deployment__InternalApiKey = s.web.INTERNAL_API_KEY = 'short'; assert.ok(runHosted(s, hosted('production')).some(x => x.includes('insuficiente')));
  s = hosted('staging'); s.web.INTERNAL_API_KEY = 'other-internal-api-key-with-at-least-32-chars'; assert.ok(runHosted(s, hosted('production')).some(x => x.includes('coincidir')));
  s = hosted('staging'); const p = hosted('production'); s.api.Deployment__InternalApiKey = s.web.INTERNAL_API_KEY = p.api.Deployment__InternalApiKey;
  assert.ok(runHosted(s, p).some(x => x.includes('reutilizar')));
});

test('alojado: API_BASE_URL debe coincidir con DEPLOYMENT_API_HOST y usar HTTPS', () => {
  for (const url of ['https://api.evil.test', 'http://api.staging.hisraa.test', 'https://api.staging.hisraa.test/v1']) {
    const s = hosted('staging'); s.web.API_BASE_URL = url; assert.ok(runHosted(s, hosted('production')).length, url);
  }
});

test('alojado: rechaza host, base, bucket, Redis o secretos compartidos', () => {
  const cases = [
    (s, p) => { for (const k of ['ConnectionStrings__DefaultConnection','MIGRATOR_CONNECTION_STRING']) s.api[k] = s.api[k].replace('ep-staging-123', 'ep-production-123'); },
    (s, p) => { s.api.FileStorage__BucketName = p.api.FileStorage__BucketName; },
    (s, p) => { s.web.REDIS_URL = p.web.REDIS_URL; s.web.DEPLOYMENT_REDIS_HOST = p.web.DEPLOYMENT_REDIS_HOST; },
    (s, p) => { s.web.SESSION_ENCRYPTION_KEY = p.web.SESSION_ENCRYPTION_KEY; },
    (s, p) => { s.api.FileStorage__SecretKey = p.api.Invitations__ResendApiKey; },
    (s, p) => { s.api.ConnectionStrings__DefaultConnection = s.api.ConnectionStrings__DefaultConnection.replace('app-staging', 'app-production'); }
  ];
  for (const mutate of cases) { const s = hosted('staging'), p = hosted('production'); mutate(s, p); assert.ok(runHosted(s, p).length); }
});

test('alojado: rechaza migrador ausente o con rol incorrecto y plantillas sin completar', () => {
  let s = hosted('staging'); s.api.MIGRATOR_CONNECTION_STRING = s.api.ConnectionStrings__DefaultConnection; assert.ok(runHosted(s, hosted('production')).some(x => x.includes('migrador')));
  s = hosted('staging'); s.web.SESSION_ENCRYPTION_KEY = 'CHANGE_ME'; assert.ok(runHosted(s, hosted('production')).some(x => x.includes('completar')));
});

test('alojado: las plantillas del repositorio se parsean y solo fallan por placeholders', async () => {
  const { readFileSync } = await import('node:fs');
  const read = name => parseEnv(readFileSync(new URL(name, import.meta.url), 'utf8'));
  const errors = validateHostedPair(read('./staging.api.env.example'), read('./staging.web.env.example'), read('./production.api.env.example'), read('./production.web.env.example'));
  assert.ok(errors.length);
  assert.ok(errors.every(x => /completar|clave inválida|TLS|base o rol|migrador|Redis|reutilizar|insuficiente|INTERNAL|pooler|restricción/.test(x)), errors.join('\n'));
});

function railway(env) {
  const r = hosted(env); const prefix = `hisraa-${env}`;
  r.web.API_BASE_URL = `http://${prefix}-api.railway.internal:8080`; delete r.web.DEPLOYMENT_API_HOST;
  r.web.REDIS_URL = `redis://default:redis-${env}@${prefix}-redis.railway.internal:6379`; delete r.web.DEPLOYMENT_REDIS_HOST;
  r.api.FileStorage__BucketName = `${prefix}-private-files-x8k2m1`;
  return r;
}

test('alojado: acepta Railway con red privada, bucket con sufijo y envío abierto en staging', () => {
  const s = railway('staging'); s.api.Invitations__RestrictRecipients = 'false'; delete s.api.Invitations__AllowedRecipients__0;
  assert.deepEqual(runHosted(s, railway('production')), []);
});

test('alojado: en Railway rechaza Redis o API privados de otro entorno y buckets ajenos', () => {
  let s = railway('staging'); s.web.REDIS_URL = 'redis://default:redis-staging@hisraa-production-redis.railway.internal:6379';
  assert.ok(runHosted(s, railway('production')).some(x => x.includes('Redis') || x.includes('DEPLOYMENT_REDIS_HOST')));
  s = railway('staging'); s.web.API_BASE_URL = 'http://hisraa-production-api.railway.internal:8080';
  assert.ok(runHosted(s, railway('production')).length);
  s = railway('staging'); s.api.FileStorage__BucketName = 'hisraa-production-private-files-x8k2m1';
  assert.ok(runHosted(s, railway('production')).some(x => x.includes('bucket')));
});
