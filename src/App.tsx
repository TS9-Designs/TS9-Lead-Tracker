import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AddLead } from './components/AddLead'
import { AllMonths } from './components/AllMonths'
import { HowItWorks } from './components/HowItWorks'
import { Login } from './components/Login'
import { MfaChallenge } from './components/MfaChallenge'
import { MfaEnroll } from './components/MfaEnroll'
import { Dashboard } from './components/Dashboard'
import { OpenRequests } from './components/OpenRequests'
import { NewPassword } from './components/NewPassword'
import { Pending } from './components/Pending'
import { Board } from './components/Board'
import { SetPassword } from './components/SetPassword'
import { Overview } from './components/Overview'
import { Sidebar, type View } from './components/Sidebar'
import { useLeads } from './hooks/useLeads'
import { useAal } from './hooks/useAal'
import { usePresence } from './hooks/usePresence'
import { TeamContext } from './lib/team'
import { RequestsContext } from './lib/requestsContext'
import { useTheme } from './hooks/useTheme'
import { lastSeenLabel, monthLabel, monthsWithData, shiftMonth, summarize, todayYM, ym } from './lib/leads'
import { configured, supabase } from './lib/supabase'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const [view, setView] = useState<View>('home')
  const [adding, setAdding] = useState(false)
  const [picked, setPicked] = useState<string | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'PASSWORD_RECOVERY') setRecovering(true)
      setSession(s)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  // null while checking. Someone with an account who is not on the approved list sees a waiting screen.
  const [approved, setApproved] = useState<boolean | null>(null)
  const userEmail = session?.user.email ?? null
  useEffect(() => {
    if (!userEmail) {
      setApproved(null)
      return
    }
    let active = true
    supabase
      .from('team_members')
      .select('email')
      .then(({ data, error }) => {
        if (!active) return
        // If the list does not exist yet, do not lock anyone out.
        setApproved(error ? true : (data?.length ?? 0) > 0)
      })
    return () => {
      active = false
    }
  }, [userEmail])

  const { aal, refresh: refreshAal } = useAal(session)
  // Leads only load once the person is approved and has entered their authenticator code.
  const ready = approved === true && aal?.current === 'aal2'
  const { leads, updates, requests, ask, resolve, loaded, error, clearError, update, add, reorder, remove, addUpdate, removeUpdate } = useLeads(ready ? session : null)
  const others = usePresence(ready ? session : null)
  const { theme, toggle: toggleTheme } = useTheme()
  const team = useMemo(() => [...new Set([session?.user.email, ...others.map((o) => o.email)].filter((e): e is string => !!e))], [session, others])
  const months = useMemo(() => monthsWithData(leads), [leads])
  const month = picked ?? (months.length ? months[months.length - 1] : todayYM())
  const summary = useMemo(() => summarize(leads, month), [leads, month])
  const requestsApi = useMemo(() => ({ requests, me: session?.user.email ?? null, ask, resolve }), [requests, session, ask, resolve])

  if (!configured)
    return <p className="mx-auto mt-24 max-w-md px-4 text-muted">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).</p>
  if (!authReady) return null
  if (!session) return <Login />
  if (recovering) {
    if (aal === null) return null
    // With two-step sign-in on, Supabase only lets a password change through after the authenticator code.
    if (aal.current !== 'aal2' && aal.next === 'aal2') return <MfaChallenge onDone={() => void refreshAal()} />
    return <NewPassword onDone={() => setRecovering(false)} />
  }
  if (approved === null) return null
  if (!approved) return <Pending email={session.user.email ?? ''} />
  if (aal === null) return null
  if (aal.current !== 'aal2') {
    // Has an authenticator: ask for the code. Has none yet: set one up.
    return aal.next === 'aal2' ? <MfaChallenge onDone={() => void refreshAal()} /> : <MfaEnroll onDone={() => void refreshAal()} />
  }

  const go = (v: View) => {
    setAdding(false)
    setView(v)
  }

  return (
    <TeamContext.Provider value={team}>
    <RequestsContext.Provider value={requestsApi}>
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar view={view} onView={go}>
        {others.map((o) => (
          <div key={o.email} className="flex items-center gap-2">
            <span aria-hidden className="grid size-7 place-items-center rounded-full border border-line-strong text-xs font-semibold text-muted">
              {o.email.charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0 leading-tight">
              <div className="max-w-[160px] truncate" title={o.email}>{o.email.split('@')[0]}</div>
              <div className="text-[11px] text-muted">{lastSeenLabel(o.lastSeen)}</div>
            </div>
          </div>
        ))}
        <div className="flex items-center gap-2">
          <span aria-hidden className="grid size-7 place-items-center rounded-full bg-accent text-xs font-semibold text-bg">
            {(session.user.email ?? '?').charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="text-[11px] text-muted">Signed in as</div>
            <div className="max-w-[160px] truncate" title={session.user.email ?? ''}>{session.user.email}</div>
          </div>
        </div>
        <button
          className="cursor-pointer px-1.5 py-1 text-muted hover:text-fg"
          onClick={toggleTheme}
        >
          {theme === 'dark' ? 'Light mode' : 'Dark mode'}
        </button>
        <SetPassword />
        <button className="cursor-pointer px-1.5 py-1 text-muted hover:text-fg" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </Sidebar>

      <main className="min-w-0 flex-1 px-4 pb-14 pt-6 md:px-6">
        <div className="mx-auto max-w-[1120px]">
          {error && (
            <p role="alert" className="mb-4 flex items-center justify-between rounded-card border border-danger px-4 py-2 text-danger">
              {error}
              <button className="cursor-pointer" onClick={clearError}>Dismiss</button>
            </p>
          )}

          {!loaded ? (
            <p className="px-4 py-7 text-center text-muted">Loading leads…</p>
          ) : view === 'home' ? (
            <Overview
              leads={leads}
              updates={updates}
              me={session.user.email ?? null}
              onOpen={(l) => { setPicked(ym(l.leadDate)); setOpenId(l.id); go('month') }}
              onAdd={() => { setPicked(todayYM()); setAdding(true); setView('month') }}
              onSeeLeads={() => go('month')}
            />
          ) : view === 'all' ? (
            <AllMonths leads={leads} onPick={(m) => { setPicked(m); go('month') }} />
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <button aria-label="Previous month" className="size-8 cursor-pointer rounded-card border border-line" onClick={() => setPicked(shiftMonth(month, -1))}>‹</button>
                <div className="min-w-[150px] text-center text-lg font-semibold">{monthLabel(month)}</div>
                <button aria-label="Next month" className="size-8 cursor-pointer rounded-card border border-line" onClick={() => setPicked(shiftMonth(month, 1))}>›</button>
              </div>
              <HowItWorks />
              <Dashboard month={month} leads={leads} summary={summary} updates={updates} requests={requests} me={session.user.email ?? null} onOpen={setOpenId} />
              <AddLead key={adding ? 'adding' : 'closed'} startOpen={adding} month={month} onAdd={add} />
              <Board leads={summary.leads} updates={updates} onReorder={reorder} me={session.user.email ?? null} openId={openId} onOpen={setOpenId} onUpdate={update} onRemove={remove} onAddUpdate={addUpdate} onRemoveUpdate={removeUpdate} />
              <OpenRequests leads={leads} onOpen={setOpenId} />
              <p className="mt-7 text-xs text-muted">
                Bonus is 5% of fees paid on new clients; repeat-client projects default to 0%. Either rate can be changed per lead under Details. Phone numbers and emails are shown to signed-in team members only; Mailchimp stays the master list for emails and texts.
              </p>
            </>
          )}
        </div>
      </main>
    </div>
    </RequestsContext.Provider>
    </TeamContext.Provider>
  )
}
