import { createEffect, createSignal, onCleanup, Show } from "solid-js"
import { Plugin, Slot, usePlugin, type SlotMap } from "@opencode/plugin/gui"
import { GitHub, pullStatus, type PullRequest } from "./contract.ts"
import { pullRequest } from "./github.ts"
import { sessionPullRequestUrl } from "./history.ts"

const colors = {
  open: { color: "#79b8ff", background: "#152d48" },
  draft: { color: "#c0c5ce", background: "#30343b" },
  merged: { color: "#d2a8ff", background: "#35234f" },
  closed: { color: "#ffaba8", background: "#492327" },
}

function PullPill(props: SlotMap["session.header"]) {
  const ctx = usePlugin()
  const [pull, setPull] = createSignal<PullRequest | null>(null)

  createEffect(() => {
    const session = props.session
    const active = props.active
    const sessionID = session.id
    setPull(null)
    if (!active) return

    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const refresh = async () => {
      try {
        const url = await sessionPullRequestUrl(session.server.client.message, sessionID, controller.signal)
        const next = url ? await ctx.main(GitHub).current(url, { signal: controller.signal }) : null
        if (!controller.signal.aborted) setPull(next)
      } catch (error) {
        if (!controller.signal.aborted) {
          setPull(null)
          console.warn("[opencode-gui-github] PR lookup failed", error, error instanceof Error ? error.stack : "")
        }
      } finally {
        if (!controller.signal.aborted) timer = setTimeout(refresh, 30_000)
      }
    }

    void refresh()
    onCleanup(() => {
      controller.abort()
      clearTimeout(timer)
    })
  })

  return (
    <Show when={pull()}>{(pr) => (
      <a
        href={pr().url}
        title={`#${pr().number} · ${pullStatus(pr())} · ${pr().title}`}
        aria-label={`Open GitHub pull request #${pr().number}, ${pullStatus(pr())}: ${pr().title}`}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          ctx.system.openExternal(pr().url)
        }}
        style={{
          ...colors[pullStatus(pr())],
          display: "inline-flex",
          "align-items": "center",
          "border-radius": "999px",
          padding: "2px 8px",
          "font-size": "12px",
          "font-weight": "600",
          "line-height": "20px",
          "text-decoration": "none",
          "white-space": "nowrap",
          "flex-shrink": "0",
        }}
      >
        #{pr().number}
      </a>
    )}</Show>
  )
}

export default Plugin.define({
  setup(ctx) {
    ctx.add(Slot, {
      at: "session.header",
      order: 10,
      render: (props) => <PullPill {...props} />,
    })
  },
  main(ctx) {
    ctx.provide(GitHub, {
      current: (url, caller) => pullRequest(url, caller.signal),
    })
  },
})
