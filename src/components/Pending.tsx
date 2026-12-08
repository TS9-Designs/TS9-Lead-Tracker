import { supabase } from '../lib/supabase'

/** Shown to someone who has an account but is not on the approved list yet. */
export function Pending({ email }: { email: string }) {
  return (
    <div className="mx-auto mt-24 max-w-sm px-4">
      <h1 className="text-[22px] font-semibold tracking-tight">Waiting for approval</h1>
      <p className="mt-1 text-muted">
        You are signed in as {email}, but this email has not been approved yet. Ask the team to add it, then reload this page.
      </p>
      <div className="mt-6 flex gap-3">
        <button className="btn btn-primary" onClick={() => window.location.reload()}>Check again</button>
        <button className="btn" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
    </div>
  )
}
