import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function parseEnv(text) {
  const result = {};
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith('#')) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line);
    if (!match || Object.hasOwn(result, match[1])) throw new Error('Formato de entorno inválido o variable duplicada.');
    if (match[2].includes('$')) throw new Error('No se permiten expansiones de variables en archivos privados.');
    result[match[1]] = match[2].replace(/^(['"])(.*)\1$/, '$2');
  }
  return result;
}

function connection(value) {
  if (/[\"']/.test(value)) return {};
  const entries = value.split(';').filter(Boolean);
  if (entries.some(item => !item.includes('='))) return {};
  const parts = Object.fromEntries(entries.map(item => {
    const index = item.indexOf('=');
    return [item.slice(0, index).trim().toLowerCase(), item.slice(index + 1).trim()];
  }));
  if (Object.keys(parts).length !== entries.length) return {};
  return { host: parts.host?.toLowerCase(), database: parts.database?.toLowerCase(), user: parts.username, password: parts.password, ssl: parts['ssl mode']?.toLowerCase() };
}

export function validatePair(staging, production) {
  const errors = [];
  const check = (valid, message) => { if (!valid) errors.push(message); };
  const resources = [];
  for (const [env, config] of [['staging', staging], ['production', production]]) {
    const prefix = `hisraa-${env}`;
    const domain = config.Deployment__BaseDomain;
    const required = ['Deployment__Environment','DEPLOYMENT_ENVIRONMENT','Deployment__ResourcePrefix','DEPLOYMENT_RESOURCE_PREFIX','Deployment__BaseDomain','Tenancy__BaseDomain','Invitations__BaseDomain','APP_BASE_DOMAIN','ASPNETCORE_ENVIRONMENT','ConnectionStrings__DefaultConnection','Authentication__Tokens__Issuer','Authentication__Tokens__Audience','Authentication__Tokens__SigningKey','SESSION_ENCRYPTION_KEY','SESSION_COOKIE_SECURE','API_BASE_URL','REDIS_URL','DEPLOYMENT_REDIS_HOST','FileStorage__ServiceUrl','FileStorage__BucketName','FileStorage__AccessKey','FileStorage__SecretKey','Invitations__Provider','Invitations__FromAddress','Invitations__ResendApiKey','Invitations__SigningKey','Invitations__Scheme','Database__AutoMigrateOnStartup','Database__SeedDevelopmentData','Authentication__Tokens__EnforceMfaForPrivilegedRoles','API_IMAGE','WEB_IMAGE','WEB_BIND_PORT'];
    for (const key of required) check(typeof config[key] === 'string' && Boolean(config[key].trim()), `${env}: falta ${key}.`);
    for (const [key, value] of Object.entries(config)) check(value && !/CHANGE_ME|REPLACE_WITH|\.invalid|example\.com/i.test(value), `${env}: completar ${key}.`);
    check(config.Deployment__Environment === env && config.DEPLOYMENT_ENVIRONMENT === env, `${env}: identidad de entorno incompatible.`);
    check(config.Deployment__ResourcePrefix === prefix && config.DEPLOYMENT_RESOURCE_PREFIX === prefix, `${env}: prefijo incompatible.`);
    check(config.ASPNETCORE_ENVIRONMENT === (env === 'staging' ? 'Staging' : 'Production'), `${env}: ASPNETCORE_ENVIRONMENT incompatible.`);
    check(Boolean(domain) && config.Tenancy__BaseDomain === domain && config.Invitations__BaseDomain === domain && config.APP_BASE_DOMAIN === domain, `${env}: dominios inconsistentes.`);
    check(env === 'staging' ? domain?.startsWith('staging.') : !domain?.split('.').includes('staging'), `${env}: dominio no corresponde al entorno.`);
    for (const key of ['API_IMAGE','WEB_IMAGE']) check(/^.+@sha256:[a-f0-9]{64}$/.test(config[key] ?? ''), `${env}: ${key} debe usar digest inmutable.`);
    check(/^[0-9]+$/.test(config.WEB_BIND_PORT ?? '') && Number(config.WEB_BIND_PORT) > 0 && Number(config.WEB_BIND_PORT) <= 65535, `${env}: puerto web inválido.`);
    const db = connection(config.ConnectionStrings__DefaultConnection ?? '');
    const dbPrefix = prefix.replaceAll('-', '_');
    check(db.database === dbPrefix && db.user === `${dbPrefix}_app` && Boolean(db.host && db.password), `${env}: base o rol de aplicación incompatible.`);
    check(db.ssl === 'verifyfull', `${env}: PostgreSQL debe verificar TLS completo.`);
    check(config.Authentication__Tokens__Issuer === `https://${domain}` && config.Authentication__Tokens__Audience === `${prefix}-api`, `${env}: issuer/audience incompatible.`);
    check(config.FileStorage__BucketName === `${prefix}-private-files`, `${env}: bucket incompatible.`);
    check(config.Database__AutoMigrateOnStartup === 'false' && config.Database__SeedDevelopmentData === 'false', `${env}: migración/seed automático prohibido.`);
    check(config.SESSION_COOKIE_SECURE === 'true', `${env}: cookies inseguras.`);
    check(['true','false'].includes(config.Authentication__Tokens__EnforceMfaForPrivilegedRoles) && (env !== 'production' || config.Authentication__Tokens__EnforceMfaForPrivilegedRoles === 'true'), `${env}: MFA obligatorio en producción y explícito en staging.`);
    check(config.Invitations__Scheme === 'https', `${env}: invitaciones deben usar HTTPS.`);
    let redis;
    try { redis = new URL(config.REDIS_URL); } catch { check(false, `${env}: REDIS_URL inválida.`); }
    check(redis?.protocol === 'rediss:' && Boolean(redis.password) && redis.hostname === config.DEPLOYMENT_REDIS_HOST && ['', '/', '/0'].includes(redis.pathname), `${env}: Redis sin TLS, credencial o identidad esperada.`);
    let api;
    try { api = new URL(config.API_BASE_URL); } catch { check(false, `${env}: API_BASE_URL inválida.`); }
    check(['http:', 'https:'].includes(api?.protocol) && (api.hostname === `${prefix}-api` || (api.hostname.startsWith(`${prefix}-api.`) && api.hostname.endsWith('.internal'))) && ['', '/'].includes(api.pathname) && !api.username && !api.password && !api.search && !api.hash, `${env}: API interna incompatible.`);
    check(/^https:\/\//.test(config.FileStorage__ServiceUrl ?? ''), `${env}: S3 debe usar HTTPS.`);
    for (const key of ['SESSION_ENCRYPTION_KEY', 'Authentication__Tokens__SigningKey']) {
      const bytes = Buffer.from(config[key] ?? '', 'base64');
      check(bytes.length === 32 && new Set(bytes).size >= 8, `${env}: clave inválida en ${key}.`);
    }
    check((config.Invitations__SigningKey?.length ?? 0) >= 32, `${env}: firma de invitaciones insuficiente.`);
    if (env === 'staging') check(config.Invitations__RestrictRecipients === 'true' && Boolean(config.Invitations__AllowedRecipients__0), 'staging: falta restricción de destinatarios.');
    resources.push({ db, redis });
  }
  check(staging.WEB_BIND_PORT !== production.WEB_BIND_PORT, 'Los puertos web deben ser distintos en el Compose compartido.');
  check(staging.Deployment__BaseDomain !== production.Deployment__BaseDomain, 'Los dominios deben ser distintos.');
  check(resources[0].db.host !== resources[1].db.host || resources[0].db.database !== resources[1].db.database, 'La base de datos no puede compartirse.');
  check(resources[0].redis?.host !== resources[1].redis?.host, 'Redis debe ser un servicio distinto.');
  check(staging.FileStorage__ServiceUrl !== production.FileStorage__ServiceUrl || staging.FileStorage__BucketName !== production.FileStorage__BucketName, 'El bucket no puede compartirse.');
  const secretKeys = ['SESSION_ENCRYPTION_KEY', 'Authentication__Tokens__SigningKey', 'Invitations__SigningKey', 'FileStorage__AccessKey', 'FileStorage__SecretKey', 'Invitations__ResendApiKey'];
  const secret = (config, key) => ['SESSION_ENCRYPTION_KEY', 'Authentication__Tokens__SigningKey'].includes(key) ? Buffer.from(config[key] ?? '', 'base64').toString('base64') : config[key]?.trim();
  for (const key of secretKeys) check(secret(staging,key) !== secret(production,key), `No reutilizar ${key} entre entornos.`);
  const productionSecrets = secretKeys.map(key => secret(production,key)).filter(Boolean);
  check(!secretKeys.some(key => secret(staging,key) && productionSecrets.includes(secret(staging,key))), 'No reutilizar secretos entre entornos, tampoco en campos distintos.');
  check(resources[0].db.password !== resources[1].db.password, 'No reutilizar la contraseña PostgreSQL.');
  check(resources[0].redis?.password !== resources[1].redis?.password, 'No reutilizar la contraseña Redis.');
  return errors;
}

const isNeonPooler = host => /-pooler\./i.test(host ?? '');

function base64Key(value) { return Buffer.from(value ?? '', 'base64'); }

// Topología alojada: API en Railway (*.api.env) y web en Vercel (*.web.env) por entorno.
export function validateHostedPair(stagingApi, stagingWeb, productionApi, productionWeb) {
  const errors = [];
  const check = (valid, message) => { if (!valid) errors.push(message); };
  const resources = [];
  const configs = [['staging', stagingApi, stagingWeb], ['production', productionApi, productionWeb]];
  for (const [env, api, web] of configs) {
    const prefix = `hisraa-${env}`;
    const dbPrefix = prefix.replaceAll('-', '_');
    const domain = api.Deployment__BaseDomain;
    const apiRequired = ['Deployment__Environment','DEPLOYMENT_ENVIRONMENT','Deployment__ResourcePrefix','DEPLOYMENT_RESOURCE_PREFIX','Deployment__BaseDomain','Deployment__InternalApiKey','Tenancy__BaseDomain','Invitations__BaseDomain','ASPNETCORE_ENVIRONMENT','ConnectionStrings__DefaultConnection','MIGRATOR_CONNECTION_STRING','Authentication__Tokens__Issuer','Authentication__Tokens__Audience','Authentication__Tokens__SigningKey','Authentication__Tokens__EnforceMfaForPrivilegedRoles','Database__AutoMigrateOnStartup','Database__SeedDevelopmentData','FileStorage__ServiceUrl','FileStorage__BucketName','FileStorage__AccessKey','FileStorage__SecretKey','Invitations__Provider','Invitations__FromAddress','Invitations__ResendApiKey','Invitations__SigningKey','Invitations__Scheme'];
    // Railway: la web llega a la API y a Redis por la red privada (<prefix>-api/-redis.railway.internal),
    // así que DEPLOYMENT_API_HOST y DEPLOYMENT_REDIS_HOST solo se exigen para los servicios públicos.
    const railwayApi = `${prefix}-api.railway.internal`;
    const railwayRedis = `${prefix}-redis.railway.internal`;
    const privateApi = safeHost(web.API_BASE_URL) === railwayApi;
    const privateRedis = safeHost(web.REDIS_URL) === railwayRedis;
    const webRequired = ['DEPLOYMENT_ENVIRONMENT','DEPLOYMENT_RESOURCE_PREFIX','APP_BASE_DOMAIN','API_BASE_URL','INTERNAL_API_KEY','REDIS_URL','SESSION_ENCRYPTION_KEY','SESSION_COOKIE_SECURE',
      ...(privateApi ? [] : ['DEPLOYMENT_API_HOST']), ...(privateRedis ? [] : ['DEPLOYMENT_REDIS_HOST'])];
    for (const [kind, config, required] of [['api', api, apiRequired], ['web', web, webRequired]]) {
      for (const key of required) check(typeof config[key] === 'string' && Boolean(config[key].trim()), `${env}/${kind}: falta ${key}.`);
      for (const [key, value] of Object.entries(config)) check(value && !/CHANGE_ME|REPLACE_WITH|\.invalid|example\.com/i.test(value), `${env}/${kind}: completar ${key}.`);
      check(config.DEPLOYMENT_ENVIRONMENT === env && config.DEPLOYMENT_RESOURCE_PREFIX === prefix, `${env}/${kind}: identidad o prefijo incompatible.`);
    }
    check(api.Deployment__Environment === env && api.Deployment__ResourcePrefix === prefix, `${env}: identidad de entorno incompatible.`);
    check(api.ASPNETCORE_ENVIRONMENT === (env === 'staging' ? 'Staging' : 'Production'), `${env}: ASPNETCORE_ENVIRONMENT incompatible.`);
    check(Boolean(domain) && api.Tenancy__BaseDomain === domain && api.Invitations__BaseDomain === domain && web.APP_BASE_DOMAIN === domain, `${env}: dominios inconsistentes.`);
    check(env === 'staging' ? domain?.startsWith('staging.') : !domain?.split('.').includes('staging'), `${env}: dominio no corresponde al entorno.`);
    const db = connection(api.ConnectionStrings__DefaultConnection ?? '');
    const migrator = connection(api.MIGRATOR_CONNECTION_STRING ?? '');
    check(db.database === dbPrefix && db.user === `${dbPrefix}_app` && Boolean(db.host && db.password), `${env}: base o rol de aplicación incompatible.`);
    check(migrator.database === dbPrefix && migrator.user === `${dbPrefix}_migrator` && migrator.host === db.host && Boolean(migrator.password) && migrator.password !== db.password, `${env}: conexión del migrador incompatible.`);
    check(db.ssl === 'verifyfull' && migrator.ssl === 'verifyfull', `${env}: PostgreSQL debe verificar TLS completo.`);
    check(!isNeonPooler(db.host) && !isNeonPooler(migrator.host), `${env}: usar el endpoint directo de Neon, nunca -pooler (RLS requiere sesión fija).`);
    check(api.Authentication__Tokens__Issuer === `https://${domain}` && api.Authentication__Tokens__Audience === `${prefix}-api`, `${env}: issuer/audience incompatible.`);
    check(new RegExp(`^${prefix}-private-files(-[a-z0-9]{4,16})?$`).test(api.FileStorage__BucketName ?? ''), `${env}: bucket incompatible.`);
    check(/^https:\/\//.test(api.FileStorage__ServiceUrl ?? ''), `${env}: S3 debe usar HTTPS.`);
    check(api.Database__AutoMigrateOnStartup === 'false' && api.Database__SeedDevelopmentData === 'false', `${env}: migración/seed automático prohibido.`);
    check(web.SESSION_COOKIE_SECURE === 'true', `${env}: cookies inseguras.`);
    check(['true','false'].includes(api.Authentication__Tokens__EnforceMfaForPrivilegedRoles) && (env !== 'production' || api.Authentication__Tokens__EnforceMfaForPrivilegedRoles === 'true'), `${env}: MFA obligatorio en producción y explícito en staging.`);
    check(api.Invitations__Scheme === 'https', `${env}: invitaciones deben usar HTTPS.`);
    if (env === 'staging') check(api.Invitations__RestrictRecipients === 'false' || (api.Invitations__RestrictRecipients === 'true' && Boolean(api.Invitations__AllowedRecipients__0)), 'staging: falta restricción de destinatarios (o RestrictRecipients=false explícito).');
    const internalKey = api.Deployment__InternalApiKey ?? '';
    check(internalKey.length >= 32, `${env}: clave interna de API insuficiente (>=32 caracteres).`);
    check(internalKey === web.INTERNAL_API_KEY, `${env}: INTERNAL_API_KEY de la web debe coincidir con Deployment__InternalApiKey.`);
    let apiUrl;
    try { apiUrl = new URL(web.API_BASE_URL); } catch { check(false, `${env}: API_BASE_URL inválida.`); }
    const expectedApiHost = `api.${domain}`;
    if (privateApi) check(apiUrl?.protocol === 'http:' && apiUrl.port === '8080' && ['', '/'].includes(apiUrl.pathname) && !apiUrl.username && !apiUrl.password && !apiUrl.search && !apiUrl.hash, `${env}: API privada debe ser http://${railwayApi}:8080.`);
    else check(apiUrl?.protocol === 'https:' && apiUrl.hostname === web.DEPLOYMENT_API_HOST && web.DEPLOYMENT_API_HOST === expectedApiHost && ['', '/'].includes(apiUrl.pathname) && !apiUrl.port && !apiUrl.username && !apiUrl.password && !apiUrl.search && !apiUrl.hash, `${env}: API_BASE_URL debe ser https://${expectedApiHost} y coincidir con DEPLOYMENT_API_HOST.`);
    let redis;
    try { redis = new URL(web.REDIS_URL); } catch { check(false, `${env}: REDIS_URL inválida.`); }
    const redisIdentity = privateRedis ? redis?.protocol === 'redis:' : redis?.protocol === 'rediss:' && redis.hostname === web.DEPLOYMENT_REDIS_HOST;
    check(redisIdentity && Boolean(redis?.password) && ['', '/', '/0'].includes(redis?.pathname), `${env}: Redis sin TLS, credencial o identidad esperada.`);
    for (const [key, value] of [['SESSION_ENCRYPTION_KEY', web.SESSION_ENCRYPTION_KEY], ['Authentication__Tokens__SigningKey', api.Authentication__Tokens__SigningKey]]) {
      const bytes = base64Key(value);
      check(bytes.length === 32 && new Set(bytes).size >= 8, `${env}: clave inválida en ${key}.`);
    }
    check((api.Invitations__SigningKey?.length ?? 0) >= 32, `${env}: firma de invitaciones insuficiente.`);
    resources.push({ db, migrator, redis, apiHost: privateApi ? railwayApi : web.DEPLOYMENT_API_HOST, api, web });
  }
  const [s, p] = resources;
  check(stagingApi.Deployment__BaseDomain !== productionApi.Deployment__BaseDomain, 'Los dominios deben ser distintos.');
  check(s.apiHost !== p.apiHost, 'El host de API no puede compartirse.');
  check(s.db.host !== p.db.host, 'El endpoint PostgreSQL (host Neon) no puede compartirse.');
  check(s.db.database !== p.db.database, 'La base de datos no puede compartirse.');
  check(s.redis?.hostname !== p.redis?.hostname, 'Redis debe ser un servicio distinto.');
  check(s.api.FileStorage__BucketName !== p.api.FileStorage__BucketName, 'El bucket no puede compartirse.');
  const secretsOf = r => [
    base64Key(r.web.SESSION_ENCRYPTION_KEY).toString('base64'),
    base64Key(r.api.Authentication__Tokens__SigningKey).toString('base64'),
    r.api.Invitations__SigningKey, r.api.FileStorage__AccessKey, r.api.FileStorage__SecretKey,
    r.api.Invitations__ResendApiKey, r.api.Deployment__InternalApiKey,
    r.db.password, r.migrator.password, r.redis?.password
  ].map(v => v?.trim()).filter(Boolean);
  const productionSecrets = new Set(secretsOf(p));
  check(!secretsOf(s).some(v => productionSecrets.has(v)), 'No reutilizar secretos entre entornos (claves, clave interna, contraseñas, tokens).');
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const files = process.argv.slice(2);
    if (![2, 4].includes(files.length)) throw new Error('Uso');
    const parsed = files.map(path => parseEnv(readFileSync(path, 'utf8')));
    // 2 archivos: Compose autoalojado. 4 archivos: staging.api staging.web production.api production.web.
    const errors = parsed.length === 2 ? validatePair(...parsed) : validateHostedPair(...parsed);
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
    else console.log('Separación de configuración aprobada. Verificar permisos y recursos reales antes de desplegar.');
  } catch { console.error('No se pudo validar. Uso: node validate-environments.mjs staging.env production.env | staging.api.env staging.web.env production.api.env production.web.env. No se muestran valores privados.'); process.exitCode = 1; }
}

function safeHost(raw) {
  try { return new URL(raw).hostname; } catch { return ''; }
}
