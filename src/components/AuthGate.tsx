import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { signInWithGoogle } from '../lib/firebase';

export function AuthGate() {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in right now.';
      if (!msg.includes('popup-closed-by-user')) {
        setError(msg);
      }
    } finally {
      setSigningIn(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f6f7f8] text-[#0f172a] flex flex-col">
      <header className="px-8 py-5 border-b border-[#e4e7ec] bg-white flex items-center justify-between gap-8">
        <span className="font-display text-lg font-bold tracking-tight text-[#0f172a] whitespace-nowrap shrink-0">
          Ledgerwise
        </span>
        <button
          type="button"
          onClick={handleSignIn}
          disabled={signingIn}
          className="px-4 py-2 text-xs font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
        >
          {signingIn ? 'Signing in...' : 'Sign in'}
        </button>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-16">
        <div className="w-full max-w-4xl grid grid-cols-1 lg:grid-cols-12 bg-white border border-[#e4e7ec]">
          <div className="lg:col-span-7 p-8 sm:p-12 flex flex-col justify-between gap-10">
            <div>
              <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight leading-tight text-[#0f172a]">
                Know which expenses build value and which are just money spent.
              </h1>
              <p className="mt-4 text-base text-[#475467] leading-relaxed max-w-xl">
                Track everyday spending, test purchases before you buy, and get direct
                feedback on where to redirect your monthly surplus.
              </p>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3 text-sm font-medium text-white bg-[#0d5c46] hover:bg-[#094635] disabled:opacity-50 transition-colors"
              >
                {signingIn && <Loader2 className="w-4 h-4 animate-spin" />}
                Continue with Google
              </button>
              {error && <p className="text-xs text-[#b42318]">{error}</p>}
              <p className="text-xs text-[#667085]">
                Your ledger, budgets, and evaluations are saved privately to your account.
              </p>
            </div>
          </div>

          <div className="lg:col-span-5 bg-[#f9fafb] border-t lg:border-t-0 lg:border-l border-[#e4e7ec] p-8 sm:p-10 flex flex-col justify-center">
            <h2 className="text-xs font-semibold text-[#667085] mb-5">
              Inside your workspace
            </h2>
            <dl className="divide-y divide-[#e4e7ec]">
              <div className="py-3.5">
                <dt className="text-sm font-semibold text-[#0f172a]">Everyday ledger</dt>
                <dd className="mt-1 text-xs text-[#475467] leading-relaxed">
                  Log expenses, income, and investments with clear monthly budgets and CSV export.
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-sm font-semibold text-[#0f172a]">Purchase advisor</dt>
                <dd className="mt-1 text-xs text-[#475467] leading-relaxed">
                  Check cost-per-use and 5-year opportunity cost before deciding to buy or skip.
                </dd>
              </div>
              <div className="py-3.5">
                <dt className="text-sm font-semibold text-[#0f172a]">Where to invest</dt>
                <dd className="mt-1 text-xs text-[#475467] leading-relaxed">
                  Turn leftover cash and avoided spending leaks into simple compounding plans.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </main>
    </div>
  );
}
