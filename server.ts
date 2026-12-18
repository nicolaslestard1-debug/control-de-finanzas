import express from 'express';
import cors from 'cors';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import dotenv from 'dotenv';

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: true });

const emptyStore = () => ({
  transactions: {},
  customCategories: { expense: [], income: [], refund: [], saving: [] },
  recurring: {},
  sheets: null,
});

// FINANZAS_DATA_FILE lets the browser tests use a throwaway file instead of your real local data.
const dataFile = process.env.FINANZAS_DATA_FILE
  ? path.resolve(process.env.FINANZAS_DATA_FILE)
  : path.join(process.cwd(), 'data', 'finanzas.json');
const dataDir = path.dirname(dataFile);

async function readStore() {
  try {
    const raw = await fs.readFile(dataFile, 'utf8');
    return { ...emptyStore(), ...JSON.parse(raw) };
  } catch {
    return emptyStore();
  }
}

// The browser fires several PUTs back to back; overlapping writeFile calls
// to the same path can interleave and leave invalid JSON behind.
let writeQueue: Promise<void> = Promise.resolve();

function writeStore(data: unknown) {
  const next = writeQueue.then(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    const tmpFile = `${dataFile}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpFile, dataFile);
  });
  writeQueue = next.catch(() => {});
  return next;
}

function lanUrls(port: number) {
  const urls = [`http://localhost:${port}`];
  try {
    const nets = os.networkInterfaces();
    for (const addrs of Object.values(nets)) {
      for (const addr of addrs || []) {
        const family = addr.family === 'IPv4' || (addr.family as unknown) === 4;
        if (family && !addr.internal) {
          urls.push(`http://${addr.address}:${port}`);
        }
      }
    }
  } catch {
    // Sandbox or OS may block interface enumeration.
  }
  return urls;
}

dotenv.config({ path: '.env' });
dotenv.config({ path: '.env.local', override: true });

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(cors());
  app.use(express.json());

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/info', (req, res) => {
    res.json({ port: PORT, urls: lanUrls(PORT) });
  });

  app.get('/api/data', async (_req, res) => {
    res.json(await readStore());
  });

  app.put('/api/data', async (req, res) => {
    const body = req.body && typeof req.body === 'object' ? req.body : emptyStore();
    await writeStore({ ...emptyStore(), ...body });
    res.json({ ok: true });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const urls = lanUrls(PORT);
    console.log(`Server running on ${urls.join(' | ')}`);
  });
}

startServer();
