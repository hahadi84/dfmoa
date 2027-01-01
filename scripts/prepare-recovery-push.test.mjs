import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { prepareRecoveryPush, prepareSnapshotPush } from "./prepare-recovery-push.mjs";

const subject = "chore(price recovery): 2026-12-29T17:56Z [skip netlify]";
const price = "data/prices/p1.json";
const git = (cwd, ...args) => execFileSync("git", [
  "-c", "user.name=Local Test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false",
  ...args,
], { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();

function commit(cwd, files, message) {
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(dirname(join(cwd, name)), { recursive: true });
    writeFileSync(join(cwd, name), value);
  }
  git(cwd, "add", ".");
  git(cwd, "commit", "-m", message);
  return git(cwd, "rev-parse", "HEAD");
}

function fixture(t, message = subject, extra = {}) {
  const root = mkdtempSync(join(tmpdir(), "dfmoa-recovery-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const origin = join(root, "source"), runner = join(root, "runner");
  git(root, "init", "-b", "main", origin);
  commit(origin, { [price]: "prior" }, "initial");
  git(root, "clone", "--depth=1", pathToFileURL(origin).href, runner);
  git(runner, "config", "user.email", "test@example.invalid");
  git(runner, "config", "user.name", "Local Test");
  git(runner, "config", "commit.gpgsign", "false");
  const local = commit(runner, { [price]: "verified", "data/history/p1.jsonl": "dated",
    "data/content/comparison-prices.json": "comparison", ...extra }, message);
  const get = (...args) => git(runner, ...args);
  const fetchMain = () => get("fetch", "--no-tags", "origin", "refs/heads/main");
  return { origin, runner, local, get, fetchMain };
}

test("a shallow recovery checkout stays unchanged if main has not moved", t => {
  const { runner, local, get, fetchMain } = fixture(t);
  fetchMain();
  assert.equal(prepareRecoveryPush(runner), "unchanged");
  assert.equal(get("rev-parse", "HEAD"), local);
});

test("keep the dated recovery on top of two intervening UI releases without replacing their changes", t => {
  const { origin, runner, local, get, fetchMain } = fixture(t);
  commit(origin, { "src/components/search.tsx": "links", "scripts/search.test.mjs": "test" }, "search");
  const latest = commit(origin, { "src/lib/related-products.ts": "cards",
    "scripts/weekly-release-policy.mjs": "release" }, "related prices");
  fetchMain();
  assert.equal(prepareRecoveryPush(runner), "rebased");
  assert.equal(get("rev-parse", "HEAD^"), latest);
  assert.equal(get("log", "-1", "--format=%s"), subject);
  assert.equal(get("diff", "--name-only", local, "HEAD", "--", "data"), "");
  assert.equal(get("show", "HEAD:src/components/search.tsx"), "links");
  assert.equal(get("show", "HEAD:src/lib/related-products.ts"), "cards");
  assert.equal(get("status", "--porcelain"), "");
  assert.equal(git(origin, "rev-parse", "HEAD"), latest);
});

test("new prices or changed collection inputs stop publication before replay", t => {
  const { origin, runner, local, get, fetchMain } = fixture(t);
  commit(origin, { "data/official-store-checks.json": "newer manual check" }, "later observation");
  fetchMain();
  assert.throws(() => prepareRecoveryPush(runner), /Upstream price data/);
  assert.equal(get("rev-parse", "HEAD"), local);
  assert.equal(get("show", "HEAD:" + price), "verified");
});

test("conflicts with newer automated observations leave both versions intact", t => {
  const { origin, runner, local, get, fetchMain } = fixture(t);
  commit(origin, { [price]: "newer" }, "morning");
  fetchMain();
  assert.throws(() => prepareRecoveryPush(runner), /Upstream price data/);
  assert.equal(get("rev-parse", "HEAD"), local);
  assert.equal(git(origin, "show", "HEAD:" + price), "newer");
});

const dailySubject = "chore(snapshot): 2027-01-01T02:48Z [skip netlify]";
const dailyFiles = {
  "data/prices/manifest.json": "2027-01-01T02:48:19Z",
  "data/last-error.json": "diagnostics",
  "data/category-collection-review.json": "review",
  "data/search-demand.json": "demand",
  "data/content/benefit-latest.json": "benefits",
  "data/content/benefit-publications.json": "publications",
  "data/content/yen-rate.json": "exchange rate",
};

test("morning snapshot tolerates a checkout UI release and keeps all dated output", t => {
  const { origin, runner, local, get, fetchMain } = fixture(t, dailySubject, dailyFiles);
  fetchMain();
  assert.equal(prepareSnapshotPush(runner), "unchanged");
  const latest = commit(origin, {
    "AGENTS.md": "approval", "src/components/checkout-tools.tsx": "UI",
    "src/components/checkout-comparison.module.css": "styles",
    "src/components/checkout-comparison.tsx": "amounts", "src/components/product-page-client.tsx": "product",
    "src/components/international-product-view.tsx": "product", "src/lib/checkout-copy.ts": "copy",
    "src/lib/checkout-tools.mjs": "calculator", "src/lib/checkout-tools-copy.ts": "labels",
    "scripts/checkout-tools.test.mjs": "tests", "scripts/weekly-release-policy.mjs": "release",
    "scripts/weekly-release-policy.test.mjs": "release tests",
  }, "release(requested-buy-compare): 2027-01-01");
  fetchMain();
  assert.equal(prepareSnapshotPush(runner), "rebased");
  assert.equal(get("rev-parse", "HEAD^"), latest);
  assert.equal(get("log", "-1", "--format=%s"), dailySubject);
  assert.equal(get("diff", "--name-only", local, "HEAD", "--", "data"), "");
  assert.equal(get("show", "HEAD:src/lib/checkout-tools.mjs"), "calculator");
  assert.equal(get("status", "--porcelain"), "");
  assert.equal(git(origin, "rev-parse", "HEAD"), latest);
});

test("morning snapshot stops on new data, collector or unknown inputs even if paths do not overlap", t => {
  const { origin, runner, local, get, fetchMain } = fixture(t, dailySubject, dailyFiles);
  const base = get("rev-parse", "HEAD^");
  for (const file of [price, "data/official-store-checks.json", "data/content/yen-rate.json",
    "data/content/benefit-reviewed/lotte.json", "src/lib/site-data.ts", "scripts/content-refresh.mjs",
    "src/lib/new-validation.mjs", ".github/workflows/snapshot.yml", "package-lock.json"]) {
    git(origin, "switch", "-C", "main", base);
    const latest = commit(origin, { [file]: "newer" }, "update");
    fetchMain();
    assert.throws(() => prepareSnapshotPush(runner), /Upstream price data/, file);
    assert.equal(get("rev-parse", "HEAD"), local);
    assert.equal(git(origin, "rev-parse", "HEAD"), latest);
  }
});

test("snapshot refuses a wrong job, a missing skip marker or unrelated local output", t => {
  const recovery = fixture(t);
  recovery.fetchMain();
  assert.throws(() => prepareSnapshotPush(recovery.runner), /matching collection commit/);
  const unmarked = fixture(t, dailySubject.replace(" [skip netlify]", ""));
  unmarked.fetchMain();
  assert.throws(() => prepareSnapshotPush(unmarked.runner), /matching collection commit/);
  const invalid = fixture(t, dailySubject, { "data/content/airline-events.json": "separate job" });
  invalid.fetchMain();
  assert.throws(() => prepareSnapshotPush(invalid.runner), /Unexpected collection files/);
});
