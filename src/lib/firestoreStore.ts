import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BudgetSettings,
  ExpenseFeedbackReport,
  InvestmentPlanItem,
  PurchaseEvaluation,
  Transaction,
} from '../types';
import { createSeedState } from '../data/seed';
import { db, handleFirestoreError, OperationType } from './firebase';

const SETTINGS_DOC_ID = 'default';

function toMillis(val: unknown): number {
  if (val instanceof Timestamp) return val.toMillis();
  if (typeof val === 'number') return val;
  return Date.now();
}

function clampStr(val: string | undefined, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

function safeNum(val: number, min = 0, max = 100_000_000): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export async function loadUserLedgerData(uid: string): Promise<{
  budgets: BudgetSettings;
  transactions: Transaction[];
  evaluations: PurchaseEvaluation[];
  investmentPlans: InvestmentPlanItem[];
  feedbackReports: Record<string, ExpenseFeedbackReport>;
}> {
  const seed = createSeedState();

  const settingsPath = `users/${uid}/settings/${SETTINGS_DOC_ID}`;
  let budgets: BudgetSettings = seed.budgets;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', SETTINGS_DOC_ID));
    if (snap.exists()) {
      const data = snap.data();
      budgets = {
        currency: data.currency ?? seed.budgets.currency,
        monthlyIncomeTarget: safeNum(data.monthlyIncomeTarget ?? seed.budgets.monthlyIncomeTarget),
        savingsTargetPct: safeNum(data.savingsTargetPct ?? seed.budgets.savingsTargetPct, 0, 95),
        categoryBudgets: {
          ...seed.budgets.categoryBudgets,
          ...(data.categoryBudgets ?? {}),
        },
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, settingsPath);
  }

  const txPath = `users/${uid}/transactions`;
  let transactions: Transaction[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'transactions'),
      where('ownerId', '==', uid),
      limit(250)
    );
    const snap = await getDocs(q);
    transactions = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        title: String(data.title ?? ''),
        amount: Number(data.amount ?? 0),
        type: data.type,
        category: String(data.category ?? 'Groceries'),
        date: String(data.date ?? ''),
        paymentMethod: data.paymentMethod ?? 'Card',
        note: typeof data.note === 'string' ? data.note : undefined,
        verdict: data.verdict ?? undefined,
        feedbackNote: typeof data.feedbackNote === 'string' ? data.feedbackNote : undefined,
        createdAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, txPath);
  }

  const evalPath = `users/${uid}/evaluations`;
  let evaluations: PurchaseEvaluation[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'evaluations'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    evaluations = snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          item: String(data.item ?? ''),
          amount: Number(data.amount ?? 0),
          category: String(data.category ?? 'Shopping'),
          frequency: data.frequency ?? 'One-time',
          usagePerYear: Number(data.usagePerYear ?? 12),
          motivation: typeof data.motivation === 'string' ? data.motivation : undefined,
          verdict: data.verdict,
          allocationTag: data.allocationTag,
          headline: String(data.headline ?? ''),
          reasoning: String(data.reasoning ?? ''),
          betterAlternative: String(data.betterAlternative ?? ''),
          investmentIdea: String(data.investmentIdea ?? ''),
          waitingRuleDays: Number(data.waitingRuleDays ?? 0),
          metrics: data.metrics,
          decision: data.decision ?? undefined,
          createdAt: toMillis(data.createdAt),
        } as PurchaseEvaluation;
      })
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, evalPath);
  }

  const planPath = `users/${uid}/investmentPlans`;
  let investmentPlans: InvestmentPlanItem[] = [];
  try {
    const q = query(
      collection(db, 'users', uid, 'investmentPlans'),
      where('ownerId', '==', uid),
      limit(25)
    );
    const snap = await getDocs(q);
    investmentPlans = snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        name: String(data.name ?? ''),
        bucket: String(data.bucket ?? 'Index Funds'),
        monthlyAmount: Number(data.monthlyAmount ?? 0),
        currentBalance: Number(data.currentBalance ?? 0),
        targetBalance: Number(data.targetBalance ?? 0),
        annualReturnPct: Number(data.annualReturnPct ?? 7),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, planPath);
  }

  const feedbackPath = `users/${uid}/feedbackReports`;
  const feedbackReports: Record<string, ExpenseFeedbackReport> = {};
  try {
    const q = query(
      collection(db, 'users', uid, 'feedbackReports'),
      where('ownerId', '==', uid),
      limit(12)
    );
    const snap = await getDocs(q);
    snap.docs.forEach((d) => {
      const data = d.data();
      const monthKey = String(data.monthKey ?? d.id);
      feedbackReports[monthKey] = {
        monthKey,
        headline: String(data.headline ?? ''),
        overallAssessment: String(data.overallAssessment ?? ''),
        whereToInvest: Array.isArray(data.whereToInvest) ? data.whereToInvest : [],
        whereNotToSpend: Array.isArray(data.whereNotToSpend) ? data.whereNotToSpend : [],
        goodPurchases: Array.isArray(data.goodPurchases) ? data.goodPurchases : [],
        nextWeekAction: String(data.nextWeekAction ?? ''),
        generatedAt: toMillis(data.createdAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, feedbackPath);
  }

  return { budgets, transactions, evaluations, investmentPlans, feedbackReports };
}

export async function saveBudgetSettings(uid: string, budgets: BudgetSettings): Promise<void> {
  const path = `users/${uid}/settings/${SETTINGS_DOC_ID}`;
  try {
    const ref = doc(db, 'users', uid, 'settings', SETTINGS_DOC_ID);
    const existingSnap = await getDoc(ref);
    const cleanBudgets: Record<string, number> = {};
    for (const [key, val] of Object.entries(budgets.categoryBudgets).slice(0, 20)) {
      cleanBudgets[key.slice(0, 60)] = safeNum(val, 0, 100_000_000);
    }

    if (existingSnap.exists()) {
      await updateDoc(ref, {
        currency: budgets.currency,
        monthlyIncomeTarget: safeNum(budgets.monthlyIncomeTarget, 0, 100_000_000),
        savingsTargetPct: safeNum(budgets.savingsTargetPct, 0, 95),
        categoryBudgets: cleanBudgets,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        ownerId: uid,
        currency: budgets.currency,
        monthlyIncomeTarget: safeNum(budgets.monthlyIncomeTarget, 0, 100_000_000),
        savingsTargetPct: safeNum(budgets.savingsTargetPct, 0, 95),
        categoryBudgets: cleanBudgets,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function upsertTransaction(
  uid: string,
  tx: Transaction,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/transactions/${tx.id}`;
  try {
    const ref = doc(db, 'users', uid, 'transactions', tx.id);
    const payload: Record<string, unknown> = {
      title: clampStr(tx.title, 100),
      amount: safeNum(tx.amount, 0.01, 100_000_000),
      type: tx.type,
      category: clampStr(tx.category, 60),
      date: tx.date,
      paymentMethod: tx.paymentMethod,
      updatedAt: serverTimestamp(),
    };
    if (tx.note && tx.note.trim()) {
      payload.note = clampStr(tx.note, 260);
    }
    if (tx.verdict) {
      payload.verdict = tx.verdict;
    }
    if (tx.feedbackNote && tx.feedbackNote.trim()) {
      payload.feedbackNote = clampStr(tx.feedbackNote, 300);
    }

    if (isNew) {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/transactions/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'transactions', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createEvaluation(uid: string, ev: PurchaseEvaluation): Promise<void> {
  const path = `users/${uid}/evaluations/${ev.id}`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: uid,
      item: clampStr(ev.item, 140),
      amount: safeNum(ev.amount, 0.01, 100_000_000),
      category: clampStr(ev.category, 60),
      frequency: ev.frequency,
      usagePerYear: safeNum(ev.usagePerYear, 1, 1000),
      verdict: ev.verdict,
      allocationTag: ev.allocationTag,
      headline: clampStr(ev.headline, 200),
      reasoning: clampStr(ev.reasoning, 800),
      betterAlternative: clampStr(ev.betterAlternative, 400),
      investmentIdea: clampStr(ev.investmentIdea, 400),
      waitingRuleDays: safeNum(ev.waitingRuleDays, 0, 365),
      metrics: ev.metrics,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (ev.motivation && ev.motivation.trim()) {
      payload.motivation = clampStr(ev.motivation, 400);
    }
    if (ev.decision) {
      payload.decision = ev.decision;
    }
    await setDoc(doc(db, 'users', uid, 'evaluations', ev.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateEvaluationDecision(
  uid: string,
  evalId: string,
  decision: 'bought' | 'skipped' | 'watching'
): Promise<void> {
  const path = `users/${uid}/evaluations/${evalId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'evaluations', evalId), {
      decision,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeEvaluation(uid: string, evalId: string): Promise<void> {
  const path = `users/${uid}/evaluations/${evalId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'evaluations', evalId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertInvestmentPlan(
  uid: string,
  plan: InvestmentPlanItem,
  isNew: boolean
): Promise<void> {
  const path = `users/${uid}/investmentPlans/${plan.id}`;
  try {
    const ref = doc(db, 'users', uid, 'investmentPlans', plan.id);
    const payload = {
      name: clampStr(plan.name, 100),
      bucket: clampStr(plan.bucket, 60),
      monthlyAmount: safeNum(plan.monthlyAmount, 0, 100_000_000),
      currentBalance: safeNum(plan.currentBalance, 0, 100_000_000),
      targetBalance: safeNum(plan.targetBalance, 0, 100_000_000),
      annualReturnPct: safeNum(plan.annualReturnPct, 0, 50),
      updatedAt: serverTimestamp(),
    };
    if (isNew) {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        createdAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(error, isNew ? OperationType.CREATE : OperationType.UPDATE, path);
  }
}

export async function removeInvestmentPlan(uid: string, planId: string): Promise<void> {
  const path = `users/${uid}/investmentPlans/${planId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'investmentPlans', planId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveFeedbackReport(
  uid: string,
  report: ExpenseFeedbackReport
): Promise<void> {
  const path = `users/${uid}/feedbackReports/${report.monthKey}`;
  try {
    const ref = doc(db, 'users', uid, 'feedbackReports', report.monthKey);
    const existsSnap = await getDoc(ref);
    const payload = {
      headline: clampStr(report.headline, 240),
      overallAssessment: clampStr(report.overallAssessment, 1000),
      whereToInvest: report.whereToInvest.slice(0, 10),
      whereNotToSpend: report.whereNotToSpend.slice(0, 10),
      goodPurchases: report.goodPurchases.slice(0, 10),
      nextWeekAction: clampStr(report.nextWeekAction, 400),
      createdAt: serverTimestamp(),
    };
    if (existsSnap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        ...payload,
        ownerId: uid,
        monthKey: report.monthKey,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/**
 * Explicit user-triggered demo seeding (strictly <= 10 documents total to respect Firestore quota).
 */
export async function seedSampleDataForUser(uid: string): Promise<void> {
  const seed = createSeedState();
  const batch = writeBatch(db);
  const path = `users/${uid}`;

  try {
    const settingsRef = doc(db, 'users', uid, 'settings', SETTINGS_DOC_ID);
    const samplePlans = seed.investmentPlans.slice(0, 2);
    const sampleEval = seed.evaluations[1];
    const evalRef = doc(db, 'users', uid, 'evaluations', sampleEval.id);
    const planRefs = samplePlans.map((p) => doc(db, 'users', uid, 'investmentPlans', p.id));

    const [settingsSnap, evalSnap, ...planSnaps] = await Promise.all([
      getDoc(settingsRef),
      getDoc(evalRef),
      ...planRefs.map((ref) => getDoc(ref)),
    ]);

    // 1. Settings (1 doc, create only if missing)
    if (!settingsSnap.exists()) {
      batch.set(settingsRef, {
        ownerId: uid,
        currency: seed.budgets.currency,
        monthlyIncomeTarget: seed.budgets.monthlyIncomeTarget,
        savingsTargetPct: seed.budgets.savingsTargetPct,
        categoryBudgets: seed.budgets.categoryBudgets,
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Sample transactions for current month (6 docs)
    const sampleTxIds = ['tx_d01', 'tx_d02', 'tx_d03', 'tx_d05', 'tx_d07', 'tx_d14'];
    const sampleTxs = seed.transactions.filter((t) => sampleTxIds.includes(t.id));
    for (const tx of sampleTxs) {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        title: tx.title,
        amount: tx.amount,
        type: tx.type,
        category: tx.category,
        date: tx.date,
        paymentMethod: tx.paymentMethod,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (tx.verdict) payload.verdict = tx.verdict;
      if (tx.feedbackNote) payload.feedbackNote = tx.feedbackNote;
      batch.set(doc(db, 'users', uid, 'transactions', tx.id), payload);
    }

    // 3. Investment plans (2 docs, create only if missing)
    samplePlans.forEach((plan, index) => {
      if (!planSnaps[index].exists()) {
        batch.set(planRefs[index], {
          ownerId: uid,
          name: plan.name,
          bucket: plan.bucket,
          monthlyAmount: plan.monthlyAmount,
          currentBalance: plan.currentBalance,
          targetBalance: plan.targetBalance,
          annualReturnPct: plan.annualReturnPct,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });

    // 4. Evaluation example (1 doc, create only if missing) -> Total <= 10 docs
    if (!evalSnap.exists()) {
      batch.set(evalRef, {
        ownerId: uid,
        item: sampleEval.item,
        amount: sampleEval.amount,
        category: sampleEval.category,
        frequency: sampleEval.frequency,
        usagePerYear: sampleEval.usagePerYear,
        motivation: sampleEval.motivation ?? '',
        verdict: sampleEval.verdict,
        allocationTag: sampleEval.allocationTag,
        headline: sampleEval.headline,
        reasoning: sampleEval.reasoning,
        betterAlternative: sampleEval.betterAlternative,
        investmentIdea: sampleEval.investmentIdea,
        waitingRuleDays: sampleEval.waitingRuleDays,
        metrics: sampleEval.metrics,
        decision: sampleEval.decision ?? 'skipped',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
