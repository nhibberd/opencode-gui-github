import type { ServerRef } from "@opencode/plugin/gui"

type MessagePage = Awaited<ReturnType<ServerRef["client"]["message"]["list"]>>

export async function sessionPullRequestUrl(
  messages: Pick<ServerRef["client"]["message"], "list">,
  sessionID: string,
  signal: AbortSignal,
) {
  let cursor: string | undefined
  do {
    const page = await messages.list({
      sessionID, limit: 100, ...(cursor ? { cursor } : { order: "desc" as const }),
    }, { signal })
    const url = latestPullRequestUrl(page.data)
    if (url) return url
    cursor = page.cursor.next ?? undefined
  } while (cursor && !signal.aborted)
  return null
}

// shortcut: public GitHub URLs only; add explicit Enterprise host support when needed.
export function latestPullRequestUrl(messages: MessagePage["data"]) {
  for (const message of messages) {
    const texts: string[] = []
    if (message.type === "user") texts.push(message.text)
    if (message.type === "shell" && message.output) texts.push(message.output.output)
    if (message.type === "assistant") {
      for (const part of message.content) {
        if (part.type === "text") texts.push(part.text)
        if (part.type === "tool" && part.state.status === "completed") {
          for (const content of part.state.content) {
            if (content.type === "text") texts.push(content.text)
          }
        }
      }
    }
    const links = texts.join("\n").match(/https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/pull\/[1-9]\d*(?![\w/])/g)
    if (links?.length) return links.at(-1)!
  }
  return null
}
