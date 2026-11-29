import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface ChatHistoryTurn {
  role: 'user' | 'assistant';
  content: string;
}

interface BuildContextPayload {
  heroName?: string;
  biomeName?: string;
  level?: number;
  weapons?: string[];
  passives?: string[];
  relics?: string[];
  gold?: number;
  shards?: number;
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'aetherforge-chronicle' });
  });

  // Multi-turn Gemini Strategy & Lore Oracle
  app.post('/api/oracle/chat', async (req, res) => {
    try {
      const { message, history, buildContext } = req.body as {
        message?: string;
        history?: ChatHistoryTurn[];
        buildContext?: BuildContextPayload;
      };

      if (!message || typeof message !== 'string' || message.trim().length === 0) {
        res.status(400).json({ error: 'Message cannot be empty.' });
        return;
      }

      const ai = getGeminiClient();

      const contextLines: string[] = [];
      if (buildContext) {
        if (buildContext.heroName) contextLines.push(`Active Hero: ${buildContext.heroName}`);
        if (buildContext.biomeName) contextLines.push(`Active Biome: ${buildContext.biomeName}`);
        if (buildContext.level !== undefined) contextLines.push(`Current Run Level: ${buildContext.level}`);
        if (buildContext.weapons?.length) contextLines.push(`Equipped Weapons: ${buildContext.weapons.join(', ')}`);
        if (buildContext.passives?.length) contextLines.push(`Equipped Passives: ${buildContext.passives.join(', ')}`);
        if (buildContext.relics?.length) contextLines.push(`Active Relics: ${buildContext.relics.join(', ')}`);
      }

      const systemInstruction = [
        'You are Archivist Vaelen, Keeper of the Aetherforge — a master tactician and dark-fantasy lore scholar inside the action roguelite "Aetherforge: Chronicle of the Abyss".',
        'Guide the player with sharp, actionable build advice, elemental reaction combos (e.g., Pyro+Cryo = Thermal Shatter, Volt+Void = Singularity Collapse, Arcane+Void = Soul Rupture, Pyro+Volt = Plasma Overload, Pyro+Venom = Blight Detonation, Cryo+Volt = Superconduct Surge), weapon evolution pairings (Lv.8 Weapon + Catalyst Passive opened in a chest), and boss survival tactics.',
        'Keep responses focused, evocative, and concise (around 90-180 words unless asked for a deep breakdown). Use clean prose and short bullet points when helpful.',
        contextLines.length > 0 ? `\nCurrent Player State:\n${contextLines.join('\n')}` : '',
      ].join('\n');

      const sdkHistory = Array.isArray(history)
        ? history
            .slice(-14)
            .filter((h) => h && typeof h.content === 'string' && h.content.trim().length > 0)
            .map((h) => ({
              role: h.role === 'assistant' ? ('model' as const) : ('user' as const),
              parts: [{ text: h.content }],
            }))
        : [];

      const chat = ai.chats.create({
        model: 'gemini-4-hydrogen',
        config: {
          systemInstruction,
        },
        history: sdkHistory,
      });

      const response = await chat.sendMessage({ message: message.trim() });
      const text = response.text ?? 'The Astral Ledger returned silence. Try rephrasing your inquiry.';

      res.json({ text });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Oracle request failed.';
      console.error('[Oracle Chat Error]', err);
      res.status(500).json({ error: msg });
    }
  });

  // Search-Grounded Mythic Archive (Google Search Tool via gemini-4-hydrogen)
  app.post('/api/oracle/search', async (req, res) => {
    try {
      const { query } = req.body as { query?: string };
      if (!query || typeof query !== 'string' || query.trim().length === 0) {
        res.status(400).json({ error: 'Search query cannot be empty.' });
        return;
      }

      const ai = getGeminiClient();

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: query.trim(),
        config: {
          systemInstruction:
            'You are the Mythic Archive Scholar of Aetherforge. Use live web search to answer questions about real-world mythology, legendary weapons (Mjolnir, Longinus, Laevateinn, Ouroboros, Vajra, Fimbulwinter, Gae Bulg), or roguelite game mechanics, connecting insights concisely back to dark-fantasy craft.',
          tools: [{ googleSearch: {} }],
        },
      });

      const text = response.text ?? 'No archive records were returned for that query.';
      const rawChunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
      const citations: Array<{ title: string; uri: string }> = [];
      const seenUris = new Set<string>();

      for (const chunk of rawChunks) {
        const web = chunk.web;
        if (web?.uri && !seenUris.has(web.uri)) {
          seenUris.add(web.uri);
          citations.push({
            title: web.title || web.uri,
            uri: web.uri,
          });
        }
      }

      res.json({ text, citations });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Archive search failed.';
      console.error('[Oracle Search Error]', err);
      res.status(500).json({ error: msg });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Aetherforge server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Aetherforge server:', err);
  process.exit(1);
});
