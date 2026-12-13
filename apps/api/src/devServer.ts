import http from 'node:http';
import { createApiHandler } from './app.js';
import { getProviders } from './providers/factory.js';

// Default to mock mode for local dev server only if APP_MODE is not explicitly set
if (!process.env.APP_MODE && process.env.NODE_ENV !== 'production') {
  process.env.APP_MODE = 'mock';
}

const port = Number(process.env.API_PORT ?? '3001');
const providers = getProviders(process.env);
const handleRequest = createApiHandler(providers);

const server = http.createServer(async (req, res) => {
  try {
    const protocol = 'http';
    const host = req.headers.host ?? `localhost:${port}`;
    const url = `${protocol}://${host}${req.url ?? '/'}`;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (Array.isArray(value)) {
        for (const v of value) headers.append(key, v);
      } else if (value !== undefined) {
        headers.set(key, value);
      }
    }

    const chunks: Buffer[] = [];
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      for await (const chunk of req) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
    }

    const webReq = new Request(url, {
      method: req.method,
      headers,
      body: chunks.length > 0 ? Buffer.concat(chunks) : undefined,
    });

    const webRes = await handleRequest(webReq);
    res.statusCode = webRes.status;
    webRes.headers.forEach((value, key) => {
      res.setHeader(key, value);
    });

    if (webRes.body) {
      const reader = webRes.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
    }
    res.end();
  } catch (err) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: err instanceof Error ? err.message : 'SERVER_ERROR' }));
  }
});

server.listen(port, () => {
  console.log(`[raktech-api] listening on http://localhost:${port} (APP_MODE=${providers.mode})`);
});
