import { sha256 } from './js/sha256.js';

// Vercel Middleware to inject environment variables
export default async function middleware(request) {
  // 防止内部 fetch 再次触发 middleware 导致 508 死循环
  if (request.headers.get('x-middleware-bypass') === '1') {
    return;
  }

  const url = new URL(request.url);

  // Only process HTML pages
  const isHtmlPage = url.pathname.endsWith('.html') || url.pathname.endsWith('/');
  if (!isHtmlPage) {
    return;
  }

  // 带上防循环请求头获取原始 HTML
  const forwardHeaders = new Headers(request.headers);
  forwardHeaders.set('x-middleware-bypass', '1');
  const response = await fetch(url.toString(), {
    method: request.method,
    headers: forwardHeaders,
  });

  // Check if it's an HTML response
  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/html')) {
    return response;
  }

  const originalHtml = await response.text();

  const password = process.env.PASSWORD || '';
  let passwordHash = '';
  if (password) {
    passwordHash = await sha256(password);
  }

  const adminpassword = process.env.ADMINPASSWORD || '';
  let adminpasswordHash = '';
  if (adminpassword) {
    adminpasswordHash = await sha256(adminpassword);
  }

  const modifiedHtml = originalHtml
    .replace(
      'window.__ENV__.PASSWORD = "{{PASSWORD}}";',
      `window.__ENV__.PASSWORD = "${passwordHash}"; // SHA-256 hash`
    )
    .replace(
      'window.__ENV__.ADMINPASSWORD = "{{ADMINPASSWORD}}";',
      `window.__ENV__.ADMINPASSWORD = "${adminpasswordHash}"; // SHA-256 hash`
    );

  const newHeaders = new Headers(response.headers);
  newHeaders.delete('content-length');
  newHeaders.delete('content-encoding');

  return new Response(modifiedHtml, {
    status: response.status,
    statusText: response.statusText,
    headers: newHeaders,
  });
}

export const config = {
  matcher: ['/', '/index.html', '/player.html', '/watch.html', '/about.html', '/privacy.html'],
};
