import type { Provider } from "./types.ts";

/** Format USD credits/usage cleanly without hiding sub-cent spend on inexpensive models. */
export function formatUsd(raw: number): string {
  const value = !Number.isFinite(raw) || raw <= 0 ? 0 : raw;
  if (value === 0) return "$0.00";
  if (value < 0.0001) return "<$0.0001";
  if (value < 0.01) return `$${value.toFixed(4)}`;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function isOpenRouterProvider(p: Pick<Provider, "kind" | "baseUrl">): boolean {
  if (p.kind === "openrouter") return true;
  if (p.kind !== "custom") return false;
  try {
    const u = new URL(p.baseUrl);
    return u.protocol === "https:" && (u.hostname === "openrouter.ai" || u.hostname === "www.openrouter.ai");
  } catch {
    return false;
  }
}
