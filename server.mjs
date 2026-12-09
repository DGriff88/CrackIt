import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  TOOLS_CATALOG,
  filterTools,
  analyzeTarget,
  decompileFunction,
  resolveSafeBridgePath
} from './lib/analyzer.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

function sendJson(res, statusCode, payload) {
  res.writeHead(statusCode, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(payload));
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (chunk) => {
      body += chunk;
      if (body.length > 65536) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error('Malformed JSON payload'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', 'http://' + (req.headers.host || 'localhost'));

    if (url.pathname === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }

    if (url.pathname === '/api/tools' && req.method === 'GET') {
      const q = url.searchParams.get('q') || '';
      sendJson(res, 200, { tools: filterTools(TOOLS_CATALOG, q) });
      return;
    }

    if (url.pathname === '/api/crack' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const result = analyzeTarget(body.target, body.engine);
      sendJson(res, result.ok ? 200 : 400, result);
      return;
    }

    if (url.pathname === '/api/decompile' && req.method === 'GET') {
      const fn = url.searchParams.get('fn') || 'auth';
      sendJson(res, 200, decompileFunction(fn));
      return;
    }

    if (url.pathname === '/api/ai-analyze' && req.method === 'POST') {
      const body = await readJsonBody(req);
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        sendJson(res, 400, { ok: false, error: 'GEMINI_API_KEY is not configured in server environment variables.' });
        return;
      }
      const ai = new GoogleGenAI({ apiKey });
      const prompt = `You are a CIA elite reverse-engineering intelligence agent analyzing classified binary pseudocode. Analyze this code and give 3 bullet points of security vulnerabilities, hidden entrypoints, and cryptographic keys:\n\n${body.code || 'No code provided'}`;
      
      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt
      });

      sendJson(res, 200, { ok: true, analysis: response.text() });
      return;
    }

    if (url.pathname === '/api/bridge' && req.method === 'GET') {
      const requested = url.searchParams.get('path') || '';
      const safeFile = resolveSafeBridgePath(__dirname, requested);
      if (!safeFile) {
        sendJson(res, 403, { error: 'Bridge path is not in the verified repository allowlist.' });
        return;
      }
      const raw = await fs.readFile(safeFile, 'utf8');
      sendJson(res, 200, {
        path: requested,
        bytes: Buffer.byteLength(raw, 'utf8'),
        content: raw.slice(0, 12000)
      });
      return;
    }

    if (url.pathname === '/api/readme' && req.method === 'GET') {
      const readme = await fs.readFile(path.join(__dirname, 'README.md'), 'utf8');
      sendJson(res, 200, { content: readme });
      return;
    }

    if (url.pathname === '/styles.css') {
      const css = await fs.readFile(path.join(PUBLIC_DIR, 'styles.css'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'text/css; charset=utf-8' });
      res.end(css);
      return;
    }

    if (url.pathname === '/app.js') {
      const js = await fs.readFile(path.join(PUBLIC_DIR, 'app.js'), 'utf8');
      res.writeHead(200, { 'Content-Type': 'application/javascript; charset=utf-8' });
      res.end(js);
      return;
    }

    const html = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
  } catch (err) {
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'Internal server error' });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`REA CIA Black Box Command Center running at http://${HOST}:${PORT}/`);
});
