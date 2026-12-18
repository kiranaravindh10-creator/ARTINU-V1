/**
 * artinu.in/invoice/:id/:code - the address in the QR printed on every invoice.
 *
 * Passes the request on to the API's soft-copy route, which checks the code
 * and draws the PDF, and shows the PDF in the browser. Kept on artinu.in so the
 * printed link is ARTINU's own, not the API host's.
 */

export const dynamic = 'force-dynamic';

const PRODUCTION_API = 'https://artinu-v1.onrender.com/api';

function apiBase(): string | null {
  const configured = [process.env.NEXT_PUBLIC_API_URL, process.env.SITEMAP_API].find((value) => value && /^https?:\/\//.test(value));
  if (configured) return configured.trim().replace(/\/+$/, '');
  return process.env.VERCEL ? PRODUCTION_API : null;
}

const text = (body: string, status: number) =>
  new Response(body, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' } });

export async function GET(_request: Request, context: { params: Promise<{ id: string; code: string }> }) {
  const { id, code } = await context.params;
  const base = apiBase();
  if (!base || !/^[A-Za-z0-9-]{8,64}$/.test(id) || !/^[A-Za-z0-9_-]{24}$/.test(code)) {
    return text('This invoice link is not valid.', 404);
  }

  let upstream: Response;
  try {
    // The API may be waking from sleep, which can take up to a minute.
    upstream = await fetch(`${base}/invoice-copy/${encodeURIComponent(id)}/${encodeURIComponent(code)}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(90_000),
    });
  } catch {
    return text('The invoice could not be loaded just now. Please try again in a minute.', 502);
  }
  if (upstream.status === 404) return text('This invoice link is not valid.', 404);
  if (!upstream.ok) return text('The invoice could not be loaded just now. Please try again in a minute.', 502);

  return new Response(upstream.body, {
    status: 200,
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': upstream.headers.get('content-disposition') ?? 'inline; filename="ARTINU-invoice.pdf"',
      'cache-control': 'private, no-store',
      'x-robots-tag': 'noindex, nofollow',
    },
  });
}
