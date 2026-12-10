import assert from "node:assert/strict"
import { mkdtemp, mkdir, realpath, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { Schema } from "effect"
import { PullRequest, pullStatus } from "../src/contract.ts"
import { pullRequest } from "../src/github.ts"
import { latestPullRequestUrl, sessionPullRequestUrl } from "../src/history.ts"

const pull = {
  number: 1222,
  title: "Add GitHub PR pill",
  url: "https://github.com/nhibberd/opencode-gui-github/pull/1222",
  state: "OPEN" as const,
  isDraft: false,
}

test("open, draft, merged and closed have distinct statuses", () => {
  assert.equal(pullStatus(pull), "open")
  assert.equal(pullStatus({ ...pull, isDraft: true }), "draft")
  assert.equal(pullStatus({ ...pull, state: "MERGED", isDraft: true }), "merged")
  assert.equal(pullStatus({ ...pull, state: "CLOSED", isDraft: true }), "closed")
})

test("only valid PR data and HTTPS pull request links are accepted", () => {
  const decode = Schema.decodeUnknownSync(PullRequest)
  assert.deepEqual(decode(pull), pull)
  assert.throws(() => decode({ ...pull, number: -1 }))
  assert.throws(() => decode({ ...pull, url: "javascript:alert(1)" }))
  assert.throws(() => decode({ ...pull, url: "https://github.com/login" }))
  assert.throws(() => decode({ ...pull, state: "UNKNOWN" }))
  assert.deepEqual(decode({ ...pull, url: "https://github.example.com/a/b/pull/12" }), {
    ...pull, url: "https://github.example.com/a/b/pull/12",
  })
})

test("CLI lookup fetches only the given PR URL and preserves failures", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "opencode-github-test-")))
  const bin = join(root, "bin")
  const previousPath = process.env.PATH
  t.after(async () => {
    process.env.PATH = previousPath
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(bin)
  const gh = join(bin, "gh")
  process.env.PATH = `${bin}:${previousPath}`
  const script = async (body: string) => writeFile(gh, `#!${process.execPath}\n${body}\n`, { mode: 0o755 })

  await script(`
    require('node:assert/strict').deepEqual(process.argv.slice(2), ['pr', 'view', ${JSON.stringify(pull.url)}, '--json', 'number,title,url,state,isDraft']);
    console.log(${JSON.stringify(JSON.stringify(pull))});
  `)
  assert.deepEqual(await pullRequest(pull.url), pull)
  await assert.rejects(pullRequest("https://evil.example/a/b/pull/1"))

  await script("console.error('authentication required'); process.exit(1)")
  await assert.rejects(pullRequest(pull.url), /authentication required/)

  await script("console.log('invalid JSON')")
  await assert.rejects(pullRequest(pull.url), SyntaxError)

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(pullRequest(pull.url, controller.signal), { name: "AbortError" })
})

test("older history pages use the cursor without conflicting ordering", async () => {
  let calls = 0
  const url = await sessionPullRequestUrl({
    async list(input) {
      calls++
      assert.equal(input.sessionID, "session")
      if (calls === 1) {
        assert.equal(input.order, "desc")
        assert.equal(input.cursor, undefined)
        return { data: [], cursor: { next: "older" } }
      }
      assert.equal(input.order, undefined)
      assert.equal(input.cursor, "older")
      return {
        data: [{ type: "user", id: "user", time: { created: 1 }, text: pull.url }],
        cursor: {},
      }
    },
  }, "session", new AbortController().signal)
  assert.equal(url, pull.url)
  assert.equal(calls, 2)
})

test("session history prefers the latest full PR URL, not bare numbers or reasoning", () => {
  const user = (text: string) => ({ type: "user" as const, id: "user", time: { created: 1 }, text })
  assert.equal(latestPullRequestUrl([user("Opened #16337")]), null)
  assert.equal(latestPullRequestUrl([user("https://evil.example/a/b/pull/1")]), null)
  assert.equal(latestPullRequestUrl([
    user(`Newest [PR](${pull.url}/files).`),
    user("https://github.com/renterra/code/pull/16337"),
  ]), "https://github.com/renterra/code/pull/16337")
  assert.equal(latestPullRequestUrl([
    user(`Compare https://github.com/renterra/code/pull/16337 with [this](${pull.url}).`),
  ]), pull.url)
  assert.equal(latestPullRequestUrl([{
    type: "assistant", id: "assistant", time: { created: 2 }, agent: "test",
    model: { id: "test", providerID: "test" },
    content: [
      { type: "tool", id: "tool", name: "shell", time: { created: 2 }, state: {
        status: "completed", input: { command: "gh pr create" },
        content: [{ type: "text", text: `Created ${pull.url}` }],
      } },
      { type: "reasoning", text: "Maybe https://github.com/a/b/pull/99" },
    ],
  }]), pull.url)
  assert.equal(latestPullRequestUrl([{
    type: "shell", id: "shell", shellID: "shell", time: { created: 3 },
    command: "gh pr create", status: "exited", exit: 0,
    output: { output: pull.url, cursor: 0, size: pull.url.length, truncated: false },
  }]), pull.url)
})
