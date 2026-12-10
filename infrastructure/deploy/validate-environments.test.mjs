import { test } from 'node:test';

import assert from 'node:assert/strict';

import { parseEnv, validatePair } from './validate-environments.mjs';



function config(env) {

  const prefix = `knorooms-${env}`;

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
 const a=config('staging'); a.API_BASE_URL='https://knorooms-staging-api.evil.test'; assert.ok(validatePair(a,config('production')).length);
 assert.throws(()=>parseEnv('KEY=literal$dollar'),/expansiones/);
});

test('exige digest de imagen y puertos distintos',()=>{
 for(const key of ['API_IMAGE','WEB_IMAGE']){const a=config('staging');a[key]='registry/app:latest';assert.ok(validatePair(a,config('production')).some(x=>x.includes('digest')));}
 const a=config('staging');a.WEB_BIND_PORT='3000';assert.ok(validatePair(a,config('production')).some(x=>x.includes('puertos')));
});

test('normaliza claves efectivas y rechaza cadenas PostgreSQL ambiguas',()=>{
 const a=config('staging'), b=config('production'); a.SESSION_ENCRYPTION_KEY=` ${b.SESSION_ENCRYPTION_KEY} `; assert.ok(validatePair(a,b).some(x=>x.includes('reutilizar')));
 for(const value of ['Host=a;Host=b;Database=knorooms_staging;Username=knorooms_staging_app;Password=abc;SSL Mode=VerifyFull', 'Host=a;Database=knorooms_staging;Username=knorooms_staging_app;Password="abc;def";SSL Mode=VerifyFull']){const c=config('staging');c.ConnectionStrings__DefaultConnection=value;assert.ok(validatePair(c,b).length);}
});
