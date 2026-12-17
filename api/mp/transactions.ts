// Vercel function: reads the latest Mercado Pago payments with the token the browser sends.
type Req = { method?: string; body?: { token?: string } };
type Res = { status: (code: number) => Res; json: (body: unknown) => void };

export default async function handler(req: Req, res: Res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }
  const token = req.body?.token;
  if (!token || typeof token !== 'string') {
    res.status(400).json({ error: 'Token is required' });
    return;
  }

  try {
    const headers = { Authorization: `Bearer ${token}` };
    let mpUserId: number | null = null;
    const userResponse = await fetch('https://api.mercadopago.com/users/me', { headers });
    if (userResponse.ok) mpUserId = (await userResponse.json()).id ?? null;

    const response = await fetch(
      'https://api.mercadopago.com/v1/payments/search?sort=date_created&criteria=desc&limit=50',
      { headers }
    );
    const data = await response.json();
    res.status(200).json({ ...data, mpUserId });
  } catch (error) {
    console.error('Error fetching MP transactions:', error);
    res.status(500).json({ error: 'Failed to fetch transactions' });
  }
}
