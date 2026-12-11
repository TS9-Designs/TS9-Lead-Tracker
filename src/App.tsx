import { useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AllMonths } from './components/AllMonths'
import { Login } from './components/Login'
import { MfaChallenge } from './components/MfaChallenge'
import { MfaEnroll } from './components/MfaEnroll'
import { NewPassword } from './components/NewPassword'
import { Pending } from './components/Pending'
import { Settings } from './components/Settings'
import { Profile } from './components/Profile'
import { AccountMenu } from './components/AccountMenu'
import { useAvatars } from './hooks/useAvatars'
import { Overview } from './components/Overview'
import { Welcome } from './components/Welcome'
import { LeadsPage } from './components/LeadsPage'
import { Sidebar, type View } from './components/Sidebar'
import { SidebarSummary } from './components/SidebarSummary'
import { useLeads } from './hooks/useLeads'
import { useAal } from './hooks/useAal'
import { usePresence } from './hooks/usePresence'
import { TeamContext } from './lib/team'
import { RequestsContext } from './lib/requestsContext'
import { useTheme } from './hooks/useTheme'
import { usePrefs } from './hooks/usePrefs'
import { monthsWithData, todayYM, ym } from './lib/leads'
import { configured, supabase } from './lib/supabase'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const { prefs, change: changePrefs } = usePrefs()
  const [view, setView] = useState<View>(prefs.startView)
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
  const { leads, updates, requests, ask, resolve, loaded, error, clearError, update, add, remove, addUpdate, removeUpdate } = useLeads(ready ? session : null)
  const others = usePresence(ready ? session : null)
  const { theme, toggle: toggleTheme } = useTheme()
  const team = useMemo(() => [...new Set([session?.user.email, ...others.map((o) => o.email)].filter((e): e is string => !!e))], [session, others])
  const avatars = useAvatars(ready ? userEmail : null, ready ? team : [])
  const months = useMemo(() => monthsWithData(leads), [leads])
  const month = picked ?? (months.length ? months[months.length - 1] : todayYM())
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

  const home = view === 'home'
  const openLead = (l: { id: string; leadDate: string }) => { setPicked(ym(l.leadDate)); setOpenId(l.id); go('month') }

  const account = (
    <AccountMenu
      email={session.user.email ?? ''}
      photo={avatars.urls[(session.user.email ?? '').toLowerCase()]}
      onProfile={() => go('profile')}
      onSignOut={() => void supabase.auth.signOut()}
    />
  )

  return (
    <TeamContext.Provider value={team}>
    <RequestsContext.Provider value={requestsApi}>
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        view={view}
        onView={go}
        account={account}
        noAside={home}
        summary={loaded && <SidebarSummary leads={leads} me={session.user.email ?? null} onOpen={openLead} />}
      />

      <main className={`min-w-0 flex-1 pb-28 md:pb-14 ${home ? 'pt-3 md:pt-0' : 'px-4 pt-4 md:px-8 md:pt-7'}`}>
        {home && (
          <Welcome
            email={session.user.email ?? ''}
            photo={avatars.urls[(session.user.email ?? '').toLowerCase()]}
            leads={leads}
            updates={updates}
            loaded={loaded}
            onView={go}
            onOpen={openLead}
            onSignOut={() => void supabase.auth.signOut()}
          />
        )}
        <div className={`mx-auto max-w-[1120px] ${home ? 'px-4 pt-6 md:px-12 md:pt-10' : ''}`}>
          {error && (
            <p role="alert" className="mb-4 flex items-center justify-between rounded-card border border-danger px-4 py-2 text-danger">
              {error}
              <button className="cursor-pointer" onClick={clearError}>Dismiss</button>
            </p>
          )}

          {view === 'profile' ? (
            <Profile email={session.user.email ?? ''} others={others} urls={avatars.urls} onUpload={avatars.upload} onRemove={avatars.remove} />
          ) : view === 'settings' ? (
            <Settings
              prefs={prefs}
              onChange={changePrefs}
              theme={theme}
              onToggleTheme={toggleTheme}
              email={session.user.email ?? ''}
              onSignOut={() => void supabase.auth.signOut()}
            />
          ) : !loaded ? (
            !home && <p className="px-4 py-7 text-center text-muted">Loading leads…</p>
          ) : view === 'home' ? (
            <Overview
              hidden={prefs.hidden}
              leads={leads}
              updates={updates}
              onOpen={openLead}
              onAdd={() => { setPicked(todayYM()); setAdding(true); setView('month') }}
              onSeeLeads={() => go('month')}
            />
          ) : view === 'all' ? (
            <AllMonths leads={leads} onPick={(m) => { setPicked(m); go('month') }} />
          ) : (
            <LeadsPage
              month={month}
              onMonth={setPicked}
              adding={adding}
              onAdd={add}
              leads={leads}
              updates={updates}
              me={session.user.email ?? null}
              openId={openId}
              onOpen={setOpenId}
              onUpdate={update}
              onRemove={remove}
              onAddUpdate={addUpdate}
              onRemoveUpdate={removeUpdate}
            />
          )}
        </div>
      </main>
    </div>
    </RequestsContext.Provider>
    </TeamContext.Provider>
  )
}
