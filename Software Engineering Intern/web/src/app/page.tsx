"use client";

import { useEffect, useState } from "react";
import { Explorer } from "@/components/Explorer";
import { PlanControls } from "@/components/PlanControls";
import { fetchDefaults } from "@/lib/api";
import type { HouseholdPlan } from "@/lib/types";
import { useExplore } from "@/lib/useExplore";

export default function HomePage() {
  const [defaults, setDefaults] = useState<HouseholdPlan | null>(null);
  const [plan, setPlan] = useState<HouseholdPlan | null>(null);
  const [defaultsError, setDefaultsError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const { exploration, error: exploreError, isUpdating, retry } = useExplore(plan);

  useEffect(() => {
    const controller = new AbortController();
    fetchDefaults(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setDefaults(data.plan);
        setPlan(data.plan);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setDefaultsError(err instanceof Error ? err.message : String(err));
      });
    return () => controller.abort();
  }, [attempt]);

  const error = defaultsError ?? exploreError;

  function handleRetry() {
    if (defaultsError) {
      setDefaultsError(null);
      setAttempt((n) => n + 1);
    } else {
      retry();
    }
  }

  let status = "Loading…";
  if (error) status = "Not up to date";
  else if (exploration && isUpdating) status = "Updating…";
  else if (exploration) {
    const futures = exploration.response.num_scenarios.toLocaleString("en-US");
    status = `${futures} simulated futures · ${Math.round(exploration.roundTripMs)} ms`;
  }

  return (
    <main className="mx-auto max-w-[90rem] px-4 py-8 sm:px-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Will your retirement money last?</h1>
          <p className="mt-1 text-stone-600">
            Set up your plan, then see what each change would do to it.
          </p>
        </div>
        <p role="status" className="text-sm text-stone-600 tabular-nums">
          {status}
        </p>
      </header>

      {error && (
        <div
          role="alert"
          className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900"
        >
          <p>
            <strong className="font-semibold">Couldn&apos;t calculate your plan.</strong> Check that
            the backend is running on port 8000.
            {exploration && " The results below are from your last working settings."}
            <span className="block text-xs text-red-800">{error}</span>
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="rounded-lg bg-red-900 px-3 py-1.5 font-medium text-white hover:bg-red-800"
          >
            Try again
          </button>
        </div>
      )}

      <div className="grid items-start gap-5 lg:grid-cols-[19rem_minmax(0,1fr)]">
        {plan && defaults && <PlanControls plan={plan} defaults={defaults} onChange={setPlan} />}
        {exploration && (
          <div
            aria-busy={isUpdating}
            // Wait before dimming, so quick updates don't flicker.
            className={`transition-opacity ${isUpdating || error ? "opacity-60 delay-300" : ""}`}
          >
            <Explorer exploration={exploration} />
            <p className="mt-5 text-xs leading-relaxed text-stone-500">
              Ending balances and shortfalls are in future dollars, not adjusted for inflation.
              Results come from simulated market returns and are not a prediction or financial
              advice.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
