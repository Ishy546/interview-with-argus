import { useEffect, useState } from "react";
import { runExplore } from "./api";
import type { ExploreResponse, HouseholdPlan } from "./types";

/** Long enough to skip half-typed numbers, short enough to feel immediate. */
const DEBOUNCE_MS = 200;

export interface Exploration {
  /** The plan these results belong to, which can lag behind the plan being edited. */
  plan: HouseholdPlan;
  response: ExploreResponse;
  roundTripMs: number;
}

/**
 * Re-runs the exploration whenever `plan` changes. Every change cancels the previous request,
 * so a slow response can never replace a newer one. Old results stay available meanwhile.
 */
export function useExplore(plan: HouseholdPlan | null) {
  const [exploration, setExploration] = useState<Exploration | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!plan) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      const started = performance.now();
      try {
        const response = await runExplore({ plan }, controller.signal);
        if (controller.signal.aborted) return;
        setExploration({ plan, response, roundTripMs: performance.now() - started });
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : String(err));
      }
    }, DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [plan, attempt]);

  return {
    exploration,
    error,
    isUpdating: plan !== null && exploration?.plan !== plan && error === null,
    retry: () => {
      setError(null);
      setAttempt((n) => n + 1);
    },
  };
}
