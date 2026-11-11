import assert from "node:assert/strict"
import { mkdtemp, mkdir, realpath, writeFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { Schema } from "effect"
import { PullRequest, pullStatus } from "../src/contract.ts"
import { currentPullRequest } from "../src/github.ts"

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

test("CLI lookup uses the workspace, handles no PR, and preserves failures", async (t) => {
  const root = await realpath(await mkdtemp(join(tmpdir(), "opencode-github-test-")))
  const bin = join(root, "bin")
  const workspace = join(root, "workspace with spaces")
  const previousPath = process.env.PATH
  t.after(async () => {
    process.env.PATH = previousPath
    await rm(root, { recursive: true, force: true })
  })
  await mkdir(bin)
  await mkdir(workspace)
  const gh = join(bin, "gh")
  process.env.PATH = `${bin}:${previousPath}`
  const script = async (body: string) => writeFile(gh, `#!${process.execPath}\n${body}\n`, { mode: 0o755 })

  await script(`
    require('node:assert/strict').equal(process.cwd(), ${JSON.stringify(workspace)});
    require('node:assert/strict').deepEqual(process.argv.slice(2), ['pr', 'view', '--json', 'number,title,url,state,isDraft']);
    console.log(${JSON.stringify(JSON.stringify(pull))});
  `)
  assert.deepEqual(await currentPullRequest(workspace), pull)

  await script("console.error('no pull requests found for branch feature'); process.exit(1)")
  assert.equal(await currentPullRequest(workspace), null)

  await script("console.error('fatal: not a git repository'); process.exit(1)")
  assert.equal(await currentPullRequest(workspace), null)

  await script("console.error('authentication required'); process.exit(1)")
  await assert.rejects(currentPullRequest(workspace), /authentication required/)

  await script("console.log('invalid JSON')")
  await assert.rejects(currentPullRequest(workspace), SyntaxError)
  await assert.rejects(currentPullRequest("relative/path"), /absolute workspace/)

  const controller = new AbortController()
  controller.abort()
  await assert.rejects(currentPullRequest(workspace, controller.signal), { name: "AbortError" })
})
