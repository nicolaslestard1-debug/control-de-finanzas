// Vercel function: Mercado Pago redirects here after the user approves access.
// Needs MP_CLIENT_ID and MP_CLIENT_SECRET in the Vercel project's environment variables.
type Req = { headers: Record<string, string | string[] | undefined>; query: Record<string, string | string[] | undefined> };
type Res = { status: (code: number) => Res; setHeader: (name: string, value: string) => void; send: (body: string) => void };

const page = (body: string) => `<html><body>${body}</body></html>`;

export default async function handler(req: Req, res: Res) {
  const code = Array.isArray(req.query.code) ? req.query.code[0] : req.query.code;
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const baseUrl = (process.env.APP_URL || `https://${host}`).trim().replace(/\/+$/, '');
  const redirectUri = `${baseUrl}/api/auth/mp/callback`;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');

  try {
    if (!code) throw new Error('Missing code');
    const tokenResponse = await fetch('https://api.mercadopago.com/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: (process.env.MP_CLIENT_ID || '').trim(),
        client_secret: (process.env.MP_CLIENT_SECRET || '').trim(),
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirectUri,
      }),
    });
    const data = await tokenResponse.json();
    if (!tokenResponse.ok) throw new Error(data.message || 'Failed to get token');

    // JSON + escaping so the values can never break out of the <script>.
    const payload = JSON.stringify({
      type: 'OAUTH_AUTH_SUCCESS',
      token: data.access_token,
      refresh_token: data.refresh_token,
    }).replace(/</g, '\\u003c');
    res.status(200).send(
      page(`<script>
        if (window.opener) {
          window.opener.postMessage(${payload}, window.location.origin);
          window.close();
        } else {
          window.location.href = '/';
        }
      </script><p>Autenticación exitosa. Esta ventana se cerrará automáticamente.</p>`)
    );
  } catch (error) {
    console.error('OAuth callback error:', error);
    res.status(200).send(page('<p>Error en la autenticación. Por favor, cerrá esta ventana e intentá de nuevo.</p>'));
  }
}
