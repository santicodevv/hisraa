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
    const prefix = `knorooms-${env}`;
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
    check(config.SESSION_COOKIE_SECURE === 'true' && config.Authentication__Tokens__EnforceMfaForPrivilegedRoles === 'true', `${env}: cookies o MFA inseguros.`);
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

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    if (process.argv.length !== 4) throw new Error('Uso: node validate-environments.mjs staging.env production.env');
    const errors = validatePair(...process.argv.slice(2).map(path => parseEnv(readFileSync(path, 'utf8'))));
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
    else console.log('Separación de configuración aprobada. Verificar permisos y recursos reales antes de desplegar.');
  } catch { console.error('No se pudo validar: archivos ausentes o formato inválido. No se muestran valores privados.'); process.exitCode = 1; }
}
