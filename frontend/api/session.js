// Only account traffic goes through this same-origin Vercel function. Public
// music and audio ranges continue to travel directly to the stream provider.
const auth = /^\/auth\/(login|register|refresh|logout)$/;
const library = /^\/library\/(history|favorites(\/[\w-]{1,100})?|playlists(\/\d+(\/order|\/tracks(\/[\w-]{1,100})?)?)?)$/;
const jwt = /^[\w-]+\.[\w-]+\.[\w-]+$/;

function cookie(name, value, lifetime) {
  return `__Secure-sonexa-${name}=${value}; Path=/api/session; Max-Age=${lifetime}; HttpOnly; Secure; SameSite=Lax`;
}

export default async function session(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const fail = (status, message) => res.status(status).json({ success: false, error: { message } });
  const { route, index } = req.query;
  const isLibrary = typeof route === 'string' && library.test(route);
  if (typeof route !== 'string' || !(isLibrary || auth.test(route))) return fail(404, 'Unknown route');
  if (isLibrary ? !['GET', 'POST', 'PUT', 'DELETE'].includes(req.method) : req.method !== 'POST') {
    return fail(405, 'Unsupported method');
  }
  const origin = req.headers.origin;
  if (req.headers['x-sonexa'] !== '1' || (origin && origin !== 'https://' + req.headers.host)) {
    return fail(403, 'Request blocked');
  }
  const base = process.env.VITE_API_URL?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\/[\w.-]+(:\d+)?\/api$/.test(base)) return fail(503, 'API endpoint is not configured');
  const url = new URL(base + route);
  if (typeof index === 'string' && /^\d+$/.test(index)) url.searchParams.set('index', index);
  const headers = { 'Content-Type': 'application/json', 'X-Sonexa': '1' };
  const access = req.cookies['__Secure-sonexa-access'];
  const refresh = req.cookies['__Secure-sonexa-refresh'];
  if (isLibrary) {
    if (!access || !jwt.test(access)) return fail(401, 'Sign in required');
    const account = req.headers['x-sonexa-account'];
    // Cross-tab consistency check only. Spring verifies the signature and expiry.
    try {
      const claims = JSON.parse(Buffer.from(access.split('.')[1], 'base64url').toString());
      if (!account || String(claims.userId) !== account) return fail(401, 'Account changed');
    } catch {
      return fail(401, 'Sign in required');
    }
    headers['X-Sonexa-Account'] = account;
    headers.Cookie = 'accessToken=' + access;
    // Render deployments prior to cookie authentication read the access JWT here.
    headers.Authorization = 'Bearer ' + access;
  } else if (route === '/auth/refresh' || route === '/auth/logout') {
    if (route === '/auth/logout') {
      res.setHeader('Set-Cookie', [cookie('access', '', 0), cookie('refresh', '', 0)]);
    }
    if (!refresh || !jwt.test(refresh)) {
      if (route === '/auth/logout') return res.status(200).json({ success: true });
      return fail(401, 'Sign in required');
    }
    headers.Cookie = 'refreshToken=' + refresh;
  }
  try {
    const upstream = await fetch(url, {
      method: req.method, headers, redirect: 'error', signal: AbortSignal.timeout(45000),
      body: req.method === 'GET' || req.body == null ? undefined : JSON.stringify(req.body),
    });
    if (upstream.status >= 500) return fail(503, 'Sonexa is temporarily unavailable');
    if (upstream.status === 401 || upstream.status === 403) {
      return fail(isLibrary ? 401 : upstream.status, route === '/auth/login' ? 'Invalid email or password' : 'Sign in required');
    }
    const payload = await upstream.json();
    if (upstream.ok && payload.success && (route === '/auth/login' || route === '/auth/refresh')) {
      const cookies = upstream.headers.getSetCookie();
      const read = name => cookies.find(line => line.startsWith(name + '=') && !line.startsWith(name + '=;'))
        ?.split(';')[0].slice(name.length + 1);
      const token = read('accessToken') || payload.data?.accessToken;
      const nextRefresh = read('refreshToken');
      const user = payload.data?.user;
      if (!user?.id || !token || !jwt.test(token) || (route === '/auth/login' && !nextRefresh)
          || (nextRefresh && !jwt.test(nextRefresh))) return fail(502, 'Invalid session response');
      const outgoing = [cookie('access', token, 900)];
      if (nextRefresh) outgoing.push(cookie('refresh', nextRefresh, 604800));
      res.setHeader('Set-Cookie', outgoing);
      return res.status(200).json({ success: true, data: { user: { id: user.id, username: user.username, email: user.email } } });
    }
    return res.status(upstream.status).json(payload);
  } catch {
    return fail(502, 'Could not reach Sonexa. Please try again.');
  }
}
