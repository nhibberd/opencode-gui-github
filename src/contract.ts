import { Schema } from "effect"
import { Ipc } from "@opencode/plugin/gui"

export const PullRequest = Schema.Struct({
  number: Schema.Int.check(Schema.isGreaterThan(0)),
  title: Schema.String,
  url: Schema.String.check(Schema.makeFilter((value) => {
    try {
      const url = new URL(value)
      return url.protocol === "https:" && !url.username && !url.password
        && /^\/[^/]+\/[^/]+\/pull\/\d+$/.test(url.pathname)
    } catch {
      return false
    }
  })),
  state: Schema.Literals(["OPEN", "CLOSED", "MERGED"]),
  isDraft: Schema.Boolean,
})

export type PullRequest = typeof PullRequest.Type

export const GitHub = Ipc.define({
  id: "opencode-gui-github.pr",
  methods: {
    current: {
      input: Schema.String.check(Schema.isMinLength(1)),
      output: Schema.NullOr(PullRequest),
    },
  },
})

export function pullStatus(pull: PullRequest) {
  if (pull.state === "MERGED") return "merged"
  if (pull.state === "CLOSED") return "closed"
  return pull.isDraft ? "draft" : "open"
}
