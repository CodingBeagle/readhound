/** The one-line status under a Profile form: a hint, or what just happened. */
export function Status({ children }: { children?: string }) {
  return (
    <p role="status" className="min-h-4 text-xs text-muted-foreground">
      {children}
    </p>
  )
}
