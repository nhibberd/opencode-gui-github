import { execFile } from "node:child_process"
import { isAbsolute } from "node:path"
import { promisify } from "node:util"
import { Schema } from "effect"
import { PullRequest } from "./contract.ts"

export async function currentPullRequest(directory: string, signal?: AbortSignal) {
  const exec = promisify(execFile)
  if (!isAbsolute(directory)) throw new Error("Expected an absolute workspace directory")

  try {
    const { stdout } = await exec("gh", [
      "pr", "view", "--json", "number,title,url,state,isDraft",
    ], {
      cwd: directory,
      signal,
      timeout: 15_000,
      maxBuffer: 1024 * 1024,
      env: { ...process.env, GH_PROMPT_DISABLED: "1" },
    })
    return Schema.decodeUnknownSync(PullRequest)(JSON.parse(stdout))
  } catch (error) {
    if (error && typeof error === "object" && "stderr" in error
      && typeof error.stderr === "string"
      && /no pull requests? found|not a git repository/i.test(error.stderr)) return null
    throw error
  }
}
