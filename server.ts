import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const firebaseConfigPath = path.resolve(__dirname, 'firebase-applet-config.json');
const firebaseConfig = JSON.parse(fs.readFileSync(firebaseConfigPath, 'utf-8')) as {
  projectId: string;
};

const adminApp = getApps().length
  ? getApp()
  : initializeApp({ projectId: firebaseConfig.projectId });
const adminAuth = getAuth(adminApp);

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in environment secrets.');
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

async function verifyCaller(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  try {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in.' });
      return;
    }
    const token = authHeader.slice(7).trim();
    if (!token) {
      res.status(401).json({ error: 'Invalid authentication token.' });
      return;
    }
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified) {
      res.status(403).json({ error: 'Please verify your email address to use AI features.' });
      return;
    }
    (req as express.Request & { uid?: string }).uid = decoded.uid;
    next();
  } catch {
    res.status(401).json({ error: 'Session verification failed. Please sign in again.' });
  }
}

interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

const ALLOWED_OCR_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // AI Financial Assistant Chatbot Endpoint
  app.post('/api/ai/assistant', verifyCaller, async (req, res) => {
    try {
      const { message, history, portfolioContext } = req.body as {
        message?: unknown;
        history?: unknown;
        portfolioContext?: unknown;
      };

      if (typeof message !== 'string' || !message.trim() || message.length > 2000) {
        res.status(400).json({ error: 'Please enter a message under 2000 characters.' });
        return;
      }

      const safeHistory: ChatTurn[] = Array.isArray(history)
        ? history
            .slice(-10)
            .filter(
              (h): h is ChatTurn =>
                Boolean(h) &&
                typeof h === 'object' &&
                (h.role === 'user' || h.role === 'assistant') &&
                typeof h.content === 'string'
            )
            .map((h) => ({ role: h.role, content: h.content.slice(0, 1500) }))
        : [];

      const safeContext =
        portfolioContext && typeof portfolioContext === 'object'
          ? JSON.stringify(portfolioContext).slice(0, 6000)
          : '{}';

      const systemInstruction = `You are ClearLedger's Senior Debt & Financial Planning Assistant.
You advise users strictly on loan management, EMI planning, prepayment strategies, bank comparisons (National, Private, Cooperative banks), debt-to-income risk, and repayment optimization.
Always ground your recommendations in the user's real portfolio numbers provided below. Keep responses concise, structured with clear bullet points, accurate numbers, and practical next steps. Never invent loan data that is not present in the context.

User Loan Portfolio Context (JSON):
${safeContext}`;

      const conversationContents = [
        ...safeHistory.map((turn) => ({
          role: turn.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: turn.content }],
        })),
        {
          role: 'user',
          parts: [{ text: message.trim() }],
        },
      ];

      const ai = getGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: conversationContents,
        config: {
          systemInstruction,
        },
      });

      const reply = (response.text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'The assistant returned an empty response.' });
        return;
      }

      res.json({ reply });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI assistant request failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Document Intelligence / OCR Extraction Endpoint
  app.post('/api/ai/ocr-document', verifyCaller, async (req, res) => {
    try {
      const { mimeType, dataUrl, fileName } = req.body as {
        mimeType?: unknown;
        dataUrl?: unknown;
        fileName?: unknown;
      };

      if (typeof mimeType !== 'string' || !ALLOWED_OCR_MIME.has(mimeType)) {
        res.status(400).json({
          error: 'Unsupported document format for OCR. Upload a PDF, PNG, JPG, WEBP, CSV, or TXT file.',
        });
        return;
      }

      if (typeof dataUrl !== 'string' || dataUrl.length > 1400000) {
        res.status(400).json({ error: 'Document payload is missing or exceeds size limits.' });
        return;
      }

      const commaIdx = dataUrl.indexOf(',');
      const base64Data = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;
      if (!base64Data) {
        res.status(400).json({ error: 'Invalid base64 document payload.' });
        return;
      }

      const ai = getGeminiClient();
      const safeFileName = typeof fileName === 'string' ? fileName.slice(0, 120) : 'document';

      const promptText = `Analyze this uploaded loan document (${safeFileName}). Extract key financial fields accurately via OCR. If a numeric field is not present in the document, return 0. Classify bankCategory as one of "National", "Private", "Cooperative", or "NBFC / Other" based on the lender name (for example SBI/PNB/BoB -> National, HDFC/ICICI/Axis/Chase -> Private, Saraswat/Cosmos/Cooperative banks -> Cooperative). Provide a clear 2-sentence plain-text summary of the document.`;

      const parts =
        mimeType === 'text/plain' || mimeType === 'text/csv'
          ? [
              {
                text: `${promptText}\n\nDocument text:\n${Buffer.from(base64Data, 'base64')
                  .toString('utf-8')
                  .slice(0, 12000)}`,
              },
            ]
          : [
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
              { text: promptText },
            ];

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              documentType: { type: Type.STRING, description: 'Sanction Letter, Repayment Receipt, Loan Statement, or Other' },
              lenderName: { type: Type.STRING, description: 'Bank or lender institution name' },
              bankCategory: { type: Type.STRING, description: 'National, Private, Cooperative, or NBFC / Other' },
              accountNumber: { type: Type.STRING, description: 'Loan account or sanction reference number' },
              principalOrAmount: { type: Type.NUMBER, description: 'Loan principal or transaction amount in numeric form' },
              interestRate: { type: Type.NUMBER, description: 'Annual interest rate percentage' },
              tenureMonths: { type: Type.NUMBER, description: 'Tenure in months' },
              emiAmount: { type: Type.NUMBER, description: 'Monthly EMI amount' },
              documentDate: { type: Type.STRING, description: 'Date in YYYY-MM-DD format if present' },
              referenceNumber: { type: Type.STRING, description: 'Receipt or UTR reference number if present' },
              summary: { type: Type.STRING, description: 'Concise 2-sentence OCR summary of key terms or payment details' },
            },
          },
        },
      });

      const rawJson = (response.text || '{}').trim();
      const extracted = JSON.parse(rawJson);
      res.json({ extracted });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Document OCR extraction failed.';
      res.status(500).json({ error: msg });
    }
  });

  // Vite middleware in dev; static build in prod
  if (process.env.NODE_ENV !== 'production') {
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
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`ClearLedger server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
