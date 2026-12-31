import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Run on the disposable evening runner after its single recovery commit.
// Never replay an observation over a newer price, history or catalog.
export function prepareRecoveryPush(cwd = process.cwd()) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
  const head = git("rev-parse", "HEAD");
  const base = git("rev-parse", "HEAD^");
  const latest = git("rev-parse", "FETCH_HEAD");
  if (latest === base) return "unchanged";

  if (git("branch", "--show-current") !== "main" || git("status", "--porcelain", "--untracked-files=no") ||
      !/^chore\(price recovery\): .* \[skip netlify\]$/.test(git("log", "-1", "--format=%s"))) {
    throw new Error("Expected a clean main branch and a price recovery commit");
  }
  git("merge-base", "--is-ancestor", base, latest);
  const changed = (from, to) => git("diff", "--no-renames", "--name-only", "-z", from, to).split("\0").filter(Boolean);
  const output = /^data\/(?:(?:prices|history)\/|content\/comparison-prices\.json$)/;
  const files = changed(base, head);
  if (!files.length || files.some(file => !output.test(file))) throw new Error("Unexpected recovery files");

  const inputs = new Set([
    "data/official-store-checks.json", "data/reviewed-product-prices.json", "data/search-demand.json",
    "data/shilla-search-cache.json", "src/lib/site-data.ts", ".github/workflows/snapshot.yml",
    "package.json", "package-lock.json",
  ]);
  const affectsCollection = file => output.test(file) || inputs.has(file) ||
    (/^(scripts|src\/lib)\/.*\.mjs$/.test(file) && !file.endsWith(".test.mjs") && file !== "scripts/weekly-release-policy.mjs");
  if (changed(base, latest).some(affectsCollection)) {
    throw new Error("Upstream price data or collection inputs changed. Hold recovery for review.");
  }

  // Keep the original observation times and skip marker. The workflow still
  // uses an ordinary fast-forward push, which rejects any later race.
  git("rebase", "--onto", latest, base);
  if (git("rev-parse", "HEAD^") !== latest ||
      git("log", "-1", "--format=%s") !== git("log", "-1", "--format=%s", head)) {
    throw new Error("Unexpected recovery commit after rebase");
  }
  git("diff", "--quiet", head, "HEAD", "--", ...files);
  return "rebased";
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  console.log("Evening price recovery:", prepareRecoveryPush());
}
