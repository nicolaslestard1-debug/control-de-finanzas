// Vercel function: returns the Mercado Pago authorization URL.
// Needs MP_CLIENT_ID in the Vercel project's environment variables.
type Req = { headers: Record<string, string | string[] | undefined> };
type Res = { status: (code: number) => Res; json: (body: unknown) => void };

export default function handler(req: Req, res: Res) {
  const clientId = (process.env.MP_CLIENT_ID || '').trim();
  if (!clientId) {
    res.status(500).json({ error: 'MP_CLIENT_ID is not configured' });
    return;
  }
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '');
  const baseUrl = (process.env.APP_URL || `https://${host}`).trim().replace(/\/+$/, '');
  const redirectUri = `${baseUrl}/api/auth/mp/callback`;
  const url = `https://auth.mercadopago.com/authorization?client_id=${encodeURIComponent(clientId)}&response_type=code&redirect_uri=${encodeURIComponent(redirectUri)}`;
  res.status(200).json({ url });
}
