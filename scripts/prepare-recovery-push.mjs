import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const priceOutput = /^data\/(?:(?:prices|history)\/|content\/comparison-prices\.json$)/;
const dailyOutput = /^data\/(?:last-error|search-demand|category-collection-review|content\/(?:benefit-latest|benefit-publications|yen-rate))\.json$/;

// The daily run reads more inputs than the evening recovery. Only replay it
// over known presentation, test or documentation changes. Unknown paths stop it.
function unrelatedToSnapshot(file) {
  return file === "AGENTS.md" || file.startsWith("docs/") ||
    /^src\/(?:app|components)\/.+\.(?:tsx|css)$/.test(file) ||
    /^src\/lib\/checkout-(?:copy\.ts|tools-copy\.ts|tools\.mjs)$/.test(file) ||
    file === "scripts/weekly-release-policy.mjs" || /^scripts\/.+\.test\.mjs$/.test(file);
}

// Run only on a disposable runner after its single data commit.
function preparePush(cwd, daily) {
  const git = (...args) => execFileSync("git", args, { cwd, encoding: "utf8" }).trimEnd();
  const head = git("rev-parse", "HEAD");
  const base = git("rev-parse", "HEAD^");
  const latest = git("rev-parse", "FETCH_HEAD");
  // Keep the existing evening fast path when no replay is needed.
  if (!daily && latest === base) return "unchanged";
  const subject = daily ? /^chore\(snapshot\): \d{4}-\d\d-\d\dT\d\d:\d\dZ \[skip netlify\]$/ :
    /^chore\(price recovery\): .* \[skip netlify\]$/;
  if (git("branch", "--show-current") !== "main" || git("status", "--porcelain", "--untracked-files=no") ||
      !subject.test(git("log", "-1", "--format=%s"))) {
    throw new Error("Expected a clean main branch and the matching collection commit");
  }
  const changed = (from, to) => git("diff", "--no-renames", "--name-only", "-z", from, to).split("\0").filter(Boolean);
  const files = changed(base, head);
  if (!files.length || files.some(file => !priceOutput.test(file) && !(daily && dailyOutput.test(file)))) {
    throw new Error("Unexpected collection files");
  }
  if (latest === base) return "unchanged";
  git("merge-base", "--is-ancestor", base, latest);

  const inputs = new Set([
    "data/official-store-checks.json", "data/reviewed-product-prices.json", "data/search-demand.json",
    "data/shilla-search-cache.json", "src/lib/site-data.ts", ".github/workflows/snapshot.yml",
    "package.json", "package-lock.json",
  ]);
  const affectsCollection = file => priceOutput.test(file) || inputs.has(file) ||
    (/^(scripts|src\/lib)\/.*\.mjs$/.test(file) && !file.endsWith(".test.mjs") && file !== "scripts/weekly-release-policy.mjs");
  if (changed(base, latest).some(file => daily ? !unrelatedToSnapshot(file) : affectsCollection(file))) {
    throw new Error("Upstream price data or collection inputs may have changed. Hold for review.");
  }

  // Keep the original observation times and skip marker. The workflow still
  // uses an ordinary fast-forward push, which rejects any later race.
  git("rebase", "--onto", latest, base);
  if (git("rev-parse", "HEAD^") !== latest ||
      git("log", "-1", "--format=%s") !== git("log", "-1", "--format=%s", head)) {
    throw new Error("Unexpected collection commit after rebase");
  }
  git("diff", "--quiet", head, "HEAD", "--", ...files);
  return "rebased";
}

export function prepareRecoveryPush(cwd = process.cwd()) {
  return preparePush(cwd, false);
}

export function prepareSnapshotPush(cwd = process.cwd()) {
  return preparePush(cwd, true);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv[2] === "--snapshot") console.log("Daily snapshot:", prepareSnapshotPush());
  else console.log("Evening price recovery:", prepareRecoveryPush());
}
