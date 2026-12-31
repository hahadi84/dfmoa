import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { prepareRecoveryPush } from "./prepare-recovery-push.mjs";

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

function fixture(t) {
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
    "data/content/comparison-prices.json": "comparison" }, subject);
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
