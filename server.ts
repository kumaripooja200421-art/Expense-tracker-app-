import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-helium';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check your key in the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function clampString(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function safeNumber(value: unknown, min = 0, max = 100_000_000): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

function computeFutureValue(amount: number, annualRate: number, years: number): number {
  return Math.round(amount * Math.pow(1 + annualRate, years) * 100) / 100;
}

function parseApiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY is not configured')) {
    return { status: 503, message: raw };
  }
  if (raw.includes('API_KEY_INVALID') || raw.includes('PERMISSION_DENIED') || raw.includes('403')) {
    return {
      status: 403,
      message: 'Unable to reach the financial advisor service. Please verify your API key in Settings > Secrets.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'Advisor rate limit reached. Please wait a moment and try again.',
    };
  }
  return {
    status: 500,
    message: raw || 'Could not generate feedback right now. Please try again.',
  };
}

function extractJsonText(rawText: string | undefined): string {
  const trimmed = (rawText ?? '').trim();
  if (!trimmed) return '';
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : trimmed;
}

interface PurchaseRequestBody {
  item: string;
  amount: number;
  category: string;
  frequency: string;
  usagePerYear?: number;
  motivation?: string;
  currency: string;
  monthlyIncome: number;
  monthlySpent: number;
  monthlyInvested: number;
  monthlySurplus: number;
}

interface CategorySummary {
  category: string;
  spent: number;
  budget: number;
  count: number;
}

interface ExpenseSample {
  title: string;
  amount: number;
  category: string;
  type: string;
  date: string;
  verdict?: string;
}

interface ExpenseFeedbackRequestBody {
  currency: string;
  monthLabel: string;
  monthlyIncome: number;
  totalSpent: number;
  totalInvested: number;
  monthlySurplus: number;
  savingsTargetPct: number;
  categories: CategorySummary[];
  recentExpenses: ExpenseSample[];
}

interface ClassifyExpenseBody {
  title: string;
  amount: number;
  category: string;
  type: string;
  note?: string;
  currency: string;
  monthlyIncome: number;
}

async function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.post('/api/advisor/evaluate-purchase', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<PurchaseRequestBody>;
      const item = clampString(body.item, 140);
      const amount = safeNumber(body.amount, 0.01, 10_000_000);
      const category = clampString(body.category, 60) || 'General';
      const frequency = clampString(body.frequency, 40) || 'One-time';
      const usagePerYear = safeNumber(body.usagePerYear ?? 12, 1, 1000);
      const motivation = clampString(body.motivation, 400);
      const currency = clampString(body.currency, 8) || 'INR';
      const monthlyIncome = safeNumber(body.monthlyIncome, 0, 10_000_000);
      const monthlySpent = safeNumber(body.monthlySpent, 0, 10_000_000);
      const monthlyInvested = safeNumber(body.monthlyInvested, 0, 10_000_000);
      const monthlySurplus = monthlyIncome - monthlySpent;

      if (!item) {
        res.status(400).json({ error: 'Please enter the item or expense you want to evaluate.' });
        return;
      }

      const annualImpact =
        frequency === 'Monthly'
          ? amount * 12
          : frequency === 'Weekly'
          ? amount * 52
          : frequency === 'Daily'
          ? amount * 365
          : amount;

      const fiveYearOpportunityCost =
        frequency === 'One-time'
          ? computeFutureValue(amount, 0.07, 5)
          : Math.round(((amount * (annualImpact / 12 / amount) * (Math.pow(1 + 0.07 / 12, 60) - 1)) / (0.07 / 12)) * 100) / 100;

      const tenYearOpportunityCost =
        frequency === 'One-time'
          ? computeFutureValue(amount, 0.07, 10)
          : Math.round(((amount * (annualImpact / 12 / amount) * (Math.pow(1 + 0.07 / 12, 120) - 1)) / (0.07 / 12)) * 100) / 100;

      const percentOfIncome = monthlyIncome > 0 ? Math.round((amount / monthlyIncome) * 1000) / 10 : 0;
      const percentOfSurplus = monthlySurplus > 0 ? Math.round((amount / monthlySurplus) * 1000) / 10 : null;
      const costPerUse = Math.round((annualImpact / Math.max(1, usagePerYear)) * 100) / 100;

      const ai = getGeminiClient();
      const prompt = [
        `Evaluate whether the following purchase is a smart, value-building expense or just money spent.`,
        `Currency: ${currency}`,
        `Item: ${item}`,
        `Amount: ${amount} ${currency} (${frequency})`,
        `Category: ${category}`,
        `Estimated uses per year: ${usagePerYear}`,
        `Annualized cost: ${annualImpact.toFixed(2)} ${currency}`,
        `Calculated cost per use: ${costPerUse.toFixed(2)} ${currency}`,
        motivation ? `User's reason/context: ${motivation}` : 'User provided no additional note.',
        `Current financial snapshot (monthly): Income ${monthlyIncome.toFixed(2)}, Expenses ${monthlySpent.toFixed(2)}, Invested ${monthlyInvested.toFixed(2)}, Surplus ${monthlySurplus.toFixed(2)}.`,
        `This purchase is ${percentOfIncome}% of monthly income.`,
        `5-year opportunity cost at 7% compounded: ${fiveYearOpportunityCost.toFixed(2)} ${currency}.`,
        `Rules for verdict:`,
        `- "Good Purchase": genuinely builds health, income, durability, time savings, or long-term value relative to cost per use and budget.`,
        `- "Essential Cost": unavoidable living/basic utility/health/grocery necessity.`,
        `- "Pause & Review": not clearly harmful, but discretionary, impulse-adjacent, high opportunity cost, or better bought cheaper/later.`,
        `- "Money Spent": poor long-term return, recurring leak, vanity/impulse spend, or strains monthly surplus.`,
        `Keep advice practical, plain-English, non-judgmental, and specific to the exact numbers above.`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction:
          'You are a candid, calm personal finance advisor. You help everyday people decide if a purchase is worth it or just money spent, grounded in cash flow, cost-per-use, and opportunity cost. Do not recommend specific tickers or guarantee investment returns.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdict: {
                type: 'string',
                enum: ['Good Purchase', 'Essential Cost', 'Pause & Review', 'Money Spent'],
              },
              allocationTag: {
                type: 'string',
                enum: ['Build Value', 'Necessity', 'Trim', 'Avoid'],
              },
              headline: {
                type: 'string',
                description: 'A sharp 6-12 word takeaway sentence.',
              },
              reasoning: {
                type: 'string',
                description: '2-3 crisp sentences explaining why, citing their actual cost-per-use or surplus.',
              },
              betterAlternative: {
                type: 'string',
                description: 'One concrete lower-cost alternative, waiting rule, or smarter way to buy.',
              },
              investmentIdea: {
                type: 'string',
                description: 'One practical idea for what to do if they skip or downsize this purchase.',
              },
              waitingRuleDays: {
                type: 'integer',
                description: 'Suggested cooling-off wait in days (0 if essential/good purchase, 7-30 if pause/avoid).',
              },
            },
            required: [
              'verdict',
              'allocationTag',
              'headline',
              'reasoning',
              'betterAlternative',
              'investmentIdea',
              'waitingRuleDays',
            ],
          },
        },
      });

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json({
        ...parsed,
        metrics: {
          annualImpact,
          fiveYearOpportunityCost,
          tenYearOpportunityCost,
          percentOfIncome,
          percentOfSurplus,
          costPerUse,
        },
      });
    } catch (error) {
      const { status, message } = parseApiError(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/advisor/expense-feedback', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<ExpenseFeedbackRequestBody>;
      const currency = clampString(body.currency, 8) || 'INR';
      const monthLabel = clampString(body.monthLabel, 40) || 'This Month';
      const monthlyIncome = safeNumber(body.monthlyIncome, 0, 10_000_000);
      const totalSpent = safeNumber(body.totalSpent, 0, 10_000_000);
      const totalInvested = safeNumber(body.totalInvested, 0, 10_000_000);
      const monthlySurplus = monthlyIncome - totalSpent - totalInvested;
      const savingsTargetPct = safeNumber(body.savingsTargetPct, 0, 95);

      const categories = Array.isArray(body.categories)
        ? body.categories.slice(0, 20).map((c) => ({
            category: clampString(c.category, 50),
            spent: safeNumber(c.spent, 0, 10_000_000),
            budget: safeNumber(c.budget, 0, 10_000_000),
            count: safeNumber(c.count, 0, 10_000),
          }))
        : [];

      const recentExpenses = Array.isArray(body.recentExpenses)
        ? body.recentExpenses.slice(0, 35).map((e) => ({
            title: clampString(e.title, 80),
            amount: safeNumber(e.amount, 0, 10_000_000),
            category: clampString(e.category, 50),
            type: clampString(e.type, 20),
            date: clampString(e.date, 20),
            verdict: clampString(e.verdict, 30),
          }))
        : [];

      const ai = getGeminiClient();
      const prompt = [
        `Audit this person's real everyday expenses for ${monthLabel} and provide actionable feedback on WHERE TO INVEST and WHERE NOT TO SPEND (what is just money spent).`,
        `Currency: ${currency}`,
        `Monthly Income: ${monthlyIncome.toFixed(2)}`,
        `Total Everyday Spending: ${totalSpent.toFixed(2)}`,
        `Already Invested / Saved: ${totalInvested.toFixed(2)}`,
        `Remaining Unallocated Cash: ${monthlySurplus.toFixed(2)}`,
        `User's target savings/investment rate: ${savingsTargetPct}% of income`,
        `Category breakdown (spent vs budget):`,
        ...categories.map(
          (c) => `- ${c.category}: ${c.spent.toFixed(2)} spent / ${c.budget.toFixed(2)} budget (${c.count} entries)`
        ),
        `Recent transactions:`,
        ...recentExpenses.map(
          (e) => `- ${e.date} | ${e.title} | ${e.amount.toFixed(2)} ${currency} | ${e.category} | ${e.type}${e.verdict ? ` | labeled: ${e.verdict}` : ''}`
        ),
        `Give concrete, realistic suggestions using exact amounts from their data. Avoid recommending specific stock tickers or guaranteed returns — stick to sound personal finance buckets (high-yield emergency buffer, broad low-cost index funds, retirement tax-advantaged accounts, paying down high-interest debt, career/skill ROI).`,
      ].join('\n');

      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: prompt,
        system_instruction:
          'You are a practical personal finance coach analyzing a user’s real monthly expense ledger. Highlight specific smart purchases, specific money-leaks to cut back, and concrete buckets where their surplus or redirected spending should be invested. Be direct, calm, grounded in their exact numbers, and concise.',
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              headline: {
                type: 'string',
                description: 'One sharp summary line about their month.',
              },
              overallAssessment: {
                type: 'string',
                description: '2-3 plain-language sentences summarizing cash flow health and biggest lever.',
              },
              whereToInvest: {
                type: 'array',
                description: '3 to 4 prioritized places to direct surplus or saved cash.',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    bucket: { type: 'string' },
                    suggestedMonthlyAmount: { type: 'number' },
                    priority: { type: 'string', enum: ['High', 'Medium', 'Growth'] },
                    rationale: { type: 'string' },
                  },
                  required: ['title', 'bucket', 'suggestedMonthlyAmount', 'priority', 'rationale'],
                },
              },
              whereNotToSpend: {
                type: 'array',
                description: '3 to 4 specific spending leaks or low-value purchases found in their ledger.',
                items: {
                  type: 'object',
                  properties: {
                    area: { type: 'string' },
                    estimatedMonthlyLeak: { type: 'number' },
                    reason: { type: 'string' },
                    practicalSwap: { type: 'string' },
                  },
                  required: ['area', 'estimatedMonthlyLeak', 'reason', 'practicalSwap'],
                },
              },
              goodPurchases: {
                type: 'array',
                description: '2 to 3 specific logged items or categories that represent genuinely smart spending.',
                items: {
                  type: 'object',
                  properties: {
                    item: { type: 'string' },
                    whyGood: { type: 'string' },
                  },
                  required: ['item', 'whyGood'],
                },
              },
              nextWeekAction: {
                type: 'string',
                description: 'One specific action they can take in the next 7 days.',
              },
            },
            required: [
              'headline',
              'overallAssessment',
              'whereToInvest',
              'whereNotToSpend',
              'goodPurchases',
              'nextWeekAction',
            ],
          },
        },
      });

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json(parsed);
    } catch (error) {
      const { status, message } = parseApiError(error);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/expenses/classify', async (req: Request, res: Response) => {
    try {
      const body = (req.body ?? {}) as Partial<ClassifyExpenseBody>;
      const title = clampString(body.title, 120);
      const amount = safeNumber(body.amount, 0.01, 10_000_000);
      const category = clampString(body.category, 60) || 'General';
      const type = clampString(body.type, 20) || 'expense';
      const note = clampString(body.note, 250);
      const currency = clampString(body.currency, 8) || 'INR';
      const monthlyIncome = safeNumber(body.monthlyIncome, 0, 10_000_000);

      if (!title) {
        res.status(400).json({ error: 'Transaction title is required.' });
        return;
      }

      if (type === 'investment') {
        res.json({
          verdict: 'Good Purchase',
          shortNote: 'Allocated toward long-term wealth building and future return.',
          fiveYearCost: computeFutureValue(amount, 0.07, 5),
        });
        return;
      }

      if (type === 'income') {
        res.json({
          verdict: 'Good Purchase',
          shortNote: 'Incoming cash flow that expands your savings and investment capacity.',
          fiveYearCost: computeFutureValue(amount, 0.07, 5),
        });
        return;
      }

      const ai = getGeminiClient();
      const interaction = await ai.interactions.create({
        model: MODEL_NAME,
        input: [
          `Classify this single everyday expense and give a crisp 1-sentence reason.`,
          `Title: ${title}`,
          `Amount: ${amount} ${currency}`,
          `Category: ${category}`,
          `Monthly income context: ${monthlyIncome} ${currency}`,
          note ? `Note: ${note}` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        system_instruction:
          'You classify everyday expenses honestly into: "Good Purchase" (builds value, health, skill, durability), "Essential Cost" (necessary living cost), "Pause & Review" (discretionary, nice-to-have), or "Money Spent" (impulse, convenience markup, recurring leak, or poor value). Keep shortNote under 18 words.',
        generation_config: { thinking_level: 'minimal' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              verdict: {
                type: 'string',
                enum: ['Good Purchase', 'Essential Cost', 'Pause & Review', 'Money Spent'],
              },
              shortNote: {
                type: 'string',
                description: 'One concise sentence explaining the verdict.',
              },
            },
            required: ['verdict', 'shortNote'],
          },
        },
      });

      const parsed = JSON.parse(extractJsonText(interaction.output_text));
      res.json({
        verdict: parsed.verdict,
        shortNote: parsed.shortNote,
        fiveYearCost: computeFutureValue(amount, 0.07, 5),
      });
    } catch (error) {
      const { status, message } = parseApiError(error);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Ledgerwise server listening on http://localhost:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
