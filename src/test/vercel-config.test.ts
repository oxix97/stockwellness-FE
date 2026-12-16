import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

interface VercelRewrite {
  source: string;
  destination: string;
}

interface VercelConfig {
  $schema?: string;
  rewrites: VercelRewrite[];
}

const VERCEL_CONFIG_PATH = path.resolve(process.cwd(), 'vercel.json');
const BACKEND_ORIGIN = 'https://stockwellness.duckdns.org';

function loadVercelConfig(): VercelConfig {
  const raw = readFileSync(VERCEL_CONFIG_PATH, 'utf8');
  return JSON.parse(raw) as VercelConfig;
}

/**
 * Vercel rewrite source 문자열(`/:path*` 접두 또는 `/(...)` 정규식)을 정규식으로 변환한다.
 */
function compileVercelSource(source: string): RegExp {
  if (source.endsWith('/:path*')) {
    const prefix = source.slice(0, -'/:path*'.length);
    const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    return new RegExp(`^${escapedPrefix}(?:\\/(.*))?$`);
  }

  if (source.startsWith('/(')) {
    return new RegExp(`^\\/${source.slice(1)}$`);
  }

  const escapedLiteral = source.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escapedLiteral}$`);
}

function resolveRewrite(rewrites: VercelRewrite[], pathname: string): string | null {
  for (const rule of rewrites) {
    const match = compileVercelSource(rule.source).exec(pathname);
    if (!match) {
      continue;
    }

    if (rule.destination.includes('/:path*')) {
      const captured = match[1] ?? '';
      return captured
        ? rule.destination.replace('/:path*', `/${captured}`)
        : rule.destination.replace('/:path*', '');
    }

    return rule.destination;
  }

  return null;
}

describe('vercel.json OAuth2 및 SPA 프록시 라우팅', () => {
  it('유효한 JSON과 공식 $schema 및 4개의 rewrite 규칙을 포함한다', () => {
    const config = loadVercelConfig();

    expect(config.$schema).toBe('https://openapi.vercel.sh/vercel.json');
    expect(Array.isArray(config.rewrites)).toBe(true);
    expect(config.rewrites).toHaveLength(4);

    for (const rule of config.rewrites) {
      expect(rule.destination).not.toContain('${');
    }

    expect(config.rewrites.slice(0, 3)).toEqual([
      {
        source: '/api/:path*',
        destination: `${BACKEND_ORIGIN}/api/:path*`,
      },
      {
        source: '/oauth2/:path*',
        destination: `${BACKEND_ORIGIN}/oauth2/:path*`,
      },
      {
        source: '/login/oauth2/:path*',
        destination: `${BACKEND_ORIGIN}/login/oauth2/:path*`,
      },
    ]);
    expect(config.rewrites[3]?.destination).toBe('/index.html');
  });

  it.each([
    ['/api', `${BACKEND_ORIGIN}/api`],
    ['/api/v1/auth/test', `${BACKEND_ORIGIN}/api/v1/auth/test`],
    ['/api/v1/auth/exchange', `${BACKEND_ORIGIN}/api/v1/auth/exchange`],
    ['/oauth2', `${BACKEND_ORIGIN}/oauth2`],
    ['/oauth2/authorization/kakao', `${BACKEND_ORIGIN}/oauth2/authorization/kakao`],
    ['/login/oauth2', `${BACKEND_ORIGIN}/login/oauth2`],
    ['/login/oauth2/code/kakao', `${BACKEND_ORIGIN}/login/oauth2/code/kakao`],
  ])('백엔드 프록시 경로 %s 를 %s 로 라우팅한다', (pathname, expectedDestination) => {
    const config = loadVercelConfig();

    expect(resolveRewrite(config.rewrites, pathname)).toBe(expectedDestination);
  });

  it.each([
    '/',
    '/login',
    '/login/',
    '/auth/callback',
    '/portfolio',
    '/stock/005930',
    '/stock/BRK.B',
  ])('SPA 경로 %s 를 /index.html 로 폴백한다', (pathname) => {
    const config = loadVercelConfig();
    const loginOauthRule = compileVercelSource('/login/oauth2/:path*');

    if (pathname.startsWith('/login')) {
      expect(loginOauthRule.test(pathname)).toBe(false);
    }

    expect(resolveRewrite(config.rewrites, pathname)).toBe('/index.html');
  });

  it('SPA 폴백 규칙 단독으로도 백엔드 예약 경로와 /assets/ 를 가로채지 않는다', () => {
    const config = loadVercelConfig();
    const spaFallbackRule = config.rewrites[3];
    expect(spaFallbackRule).toBeDefined();

    const spaRegex = compileVercelSource(spaFallbackRule.source);

    const excludedPaths = [
      '/api',
      '/api/',
      '/api/v1/auth/test',
      '/oauth2',
      '/oauth2/',
      '/oauth2/authorization/kakao',
      '/login/oauth2',
      '/login/oauth2/',
      '/login/oauth2/code/kakao',
      '/assets/index-abc123.js',
    ];

    for (const pathname of excludedPaths) {
      expect(spaRegex.test(pathname)).toBe(false);
    }

    const includedPaths = ['/', '/login', '/auth/callback', '/portfolio', '/stock/BRK.B'];

    for (const pathname of includedPaths) {
      expect(spaRegex.test(pathname)).toBe(true);
    }
  });
});
