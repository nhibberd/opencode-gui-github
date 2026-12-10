import { execFile } from "node:child_process"
import { promisify } from "node:util"
import { Schema } from "effect"
import { PullRequest, PullRequestUrl } from "./contract.ts"

export async function pullRequest(url: string, signal?: AbortSignal) {
  Schema.decodeUnknownSync(PullRequestUrl)(url)
  const { stdout } = await promisify(execFile)("gh", [
    "pr", "view", url, "--json", "number,title,url,state,isDraft",
  ], {
    signal,
    timeout: 15_000,
    maxBuffer: 1024 * 1024,
    env: { ...process.env, GH_PROMPT_DISABLED: "1" },
  })
  return Schema.decodeUnknownSync(PullRequest)(JSON.parse(stdout))
}
