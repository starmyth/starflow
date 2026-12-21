declare namespace Cloudflare {
  interface Env {
    DB: D1Database
    GITHUB_CLIENT_ID?: string
    GITHUB_CLIENT_SECRET?: string
    APP_ORIGIN?: string
  }
  interface GlobalProps { mainModule: typeof import('./index') }
}
interface ExecutionContext<Props = unknown> {
  readonly exports: Cloudflare.Exports
}
