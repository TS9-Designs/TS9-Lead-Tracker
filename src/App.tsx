import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { Activity } from './components/Activity'
import { Replies } from './components/Replies'
import { Website } from './components/Website'
import { Competitors } from './components/Competitors'
import { useSnapshots } from './hooks/useSnapshots'
import { useCompetitors } from './hooks/useCompetitors'
import { AllMonths } from './components/AllMonths'
import { BonusPage } from './components/BonusPage'
import { Login } from './components/Login'
import { MfaChallenge } from './components/MfaChallenge'
import { MfaEnroll } from './components/MfaEnroll'
import { NewPassword } from './components/NewPassword'
import { Pending } from './components/Pending'
import { Settings } from './components/Settings'
import { Profile } from './components/Profile'
import { AccountMenu } from './components/AccountMenu'
import { Notifications } from './components/Notifications'
import { useAvatars } from './hooks/useAvatars'
import { Overview } from './components/Overview'
import { Welcome } from './components/Welcome'
import { LeadsPage } from './components/LeadsPage'
import { LeadDialog } from './components/LeadDialog'
import { ErrorBanner } from './components/ErrorBanner'
import { UndoDelete } from './components/UndoDelete'
import { Sidebar } from './components/Sidebar'
import { Splash } from './components/Splash'
import { SidebarSummary } from './components/SidebarSummary'
import { useLeads } from './hooks/useLeads'
import { useReplies } from './hooks/useReplies'
import { waiting } from './lib/replies'
import { useNames } from './hooks/useNames'
import { useAal } from './hooks/useAal'
import { useToday } from './hooks/useToday'
import { usePresence } from './hooks/usePresence'
import { MembersContext, NamesContext, TeamContext, roleOf } from './lib/team'
import { usePayouts } from './hooks/usePayouts'
import { RequestsContext } from './lib/requestsContext'
import { useTheme } from './hooks/useTheme'
import { usePrefs } from './hooks/usePrefs'
import { HistoryContext } from './lib/historyContext'
import { noticesFor } from './lib/notifications'
import { recentlyDeleted } from './lib/history'
import { useSeen } from './hooks/useSeen'
import { usePush } from './hooks/usePush'
import { monthsWithData, openingMonth } from './lib/leads'
import { navigate, pathFor, useLocation } from './lib/router'
import { configured, supabase } from './lib/supabase'

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  const [recovering, setRecovering] = useState(false)
  const { prefs, change: changePrefs } = usePrefs()
  const { pathname, params, route } = useLocation()
  const openId = params.get('lead')
  // "Add lead" on the dashboard opens the Leads page with the form showing.
  const adding = (window.history.state as { adding?: boolean } | null)?.adding === true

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

  // Someone with an account who is not on the approved list sees a waiting screen.
  // The answer is kept with whose it is, so signing in as someone else never reuses it.
  const [membership, setMembership] = useState<{ email: string; approved: boolean } | null>(null)
  const userEmail = session?.user.email ?? null
  useEffect(() => {
    if (!userEmail) return
    let active = true
    supabase
      .from('team_members')
      .select('email')
      .eq('email', userEmail.toLowerCase())
      .then(({ data, error }) => {
        if (!active) return
        // If the list does not exist yet, do not lock anyone out.
        setMembership({ email: userEmail, approved: error ? true : (data?.length ?? 0) > 0 })
      })
    return () => {
      active = false
    }
  }, [userEmail])
  /** null while checking. */
  const approved = userEmail && membership?.email === userEmail ? membership.approved : null

  const { aal, refresh: refreshAal } = useAal(session)
  // Leads only load once the person is approved and has entered their authenticator code.
  const ready = approved === true && aal?.current === 'aal2'
  const { leads, updates, requests, history, undo, restore, ask, resolve, loaded, error, clearError, update, add, remove, addUpdate, editUpdate, removeUpdate } = useLeads(ready ? session : null)
  const repliesApi = useReplies(ready ? session : null)
  const siteApi = useSnapshots(ready ? session : null)
  const rivalsApi = useCompetitors(ready ? session : null)
  const others = usePresence(ready ? session : null)
  const { choice: themeChoice, choose: chooseTheme } = useTheme()
  const team = useMemo(() => [...new Set([session?.user.email, ...others.map((o) => o.email)].filter((e): e is string => !!e))], [session, others])
  const { names, members, setMyName } = useNames(ready ? userEmail : null)
  const avatars = useAvatars(ready ? userEmail : null, ready ? team : [])
  const months = useMemo(() => monthsWithData(leads), [leads])
  // Read here, at the top, so the whole tracker redraws at midnight: "today" and "this month" move on
  // even when the tab was left open overnight.
  const thisMonth = useToday().slice(0, 7)
  const month = (route.page === 'leads' && route.month) || openingMonth(months, thisMonth)

  // Opening the tracker at its front door takes you to the page chosen in Settings, once.
  const started = useRef(false)
  useEffect(() => {
    if (!ready || started.current) return
    started.current = true
    if (window.location.pathname === '/' && prefs.startView === 'month') navigate('/leads' + window.location.search, { replace: true })
  }, [ready, prefs.startView])

  // A lead opens over whatever page you are on, as ?lead=<id>, so it can be linked to and closed with Back.
  const openLead = useCallback(
    (id: string) => navigate(`${pathname}?lead=${encodeURIComponent(id)}`, { keepScroll: true, state: { overlay: true } }),
    [pathname],
  )
  const closeLead = useCallback(() => {
    // Opened from inside the app: step back. Arrived on a link: just take the lead off the address.
    if ((window.history.state as { overlay?: boolean } | null)?.overlay) window.history.back()
    else navigate(pathname, { replace: true, keepScroll: true })
  }, [pathname])
  const requestsApi = useMemo(() => ({ requests, me: session?.user.email ?? null, ask, resolve }), [requests, session, ask, resolve])
  const historyApi = useMemo(() => ({ history, undo, restore }), [history, undo, restore])
  const { seenAt, markSeen } = useSeen(ready ? userEmail : null)
  const push = usePush(ready ? userEmail : null)
  const { forget } = push
  const signOut = useCallback(async () => {
    await forget()
    await supabase.auth.signOut()
  }, [forget])
  // The lead just deleted, offered back until dismissed.
  const [gone, setGone] = useState<{ id: string; name: string } | null>(null)
  const removeLead = useCallback(
    async (id: string) => {
      const name = leads.find((l) => l.id === id)?.name ?? ''
      if (await remove(id)) setGone({ id, name })
    },
    [leads, remove],
  )
  // Ready once the deletion is in the history, which is what undoing restores from.
  const undoable = gone ? recentlyDeleted(history, leads).find((d) => d.lead.id === gone.id) : undefined
  const { payouts } = usePayouts(!!ready)
  const myRole = roleOf(userEmail, members)
  const notices = useMemo(
    () => (userEmail ? noticesFor(userEmail, leads, requests, history, undefined, payouts, myRole) : []),
    [userEmail, leads, requests, history, payouts, myRole],
  )

  if (!configured)
    return <p className="mx-auto mt-24 max-w-md px-4 text-muted">Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see README).</p>
  if (!authReady) return <Splash />
  if (!session) return <Login />
  if (recovering) {
    if (aal === null) return <Splash />
    // With two-step sign-in on, Supabase only lets a password change through after the authenticator code.
    if (aal.current !== 'aal2' && aal.next === 'aal2') return <MfaChallenge onDone={() => void refreshAal()} />
    return <NewPassword onDone={() => setRecovering(false)} />
  }
  if (approved === null) return <Splash />
  if (!approved) return <Pending email={session.user.email ?? ''} />
  if (aal === null) return <Splash />
  if (aal.current !== 'aal2') {
    // Has an authenticator: ask for the code. Has none yet: set one up.
    return aal.next === 'aal2' ? <MfaChallenge onDone={() => void refreshAal()} /> : <MfaEnroll onDone={() => void refreshAal()} />
  }

  const page = route.page
  const home = page === 'home'
  const open = openId ? leads.find((l) => l.id === openId) : undefined

  const account = (
    <AccountMenu
      email={session.user.email ?? ''}
      photo={avatars.urls[(session.user.email ?? '').toLowerCase()]}
      onProfile={() => navigate('/profile')}
      onSignOut={() => void signOut()}
    />
  )

  return (
    <TeamContext.Provider value={team}>
    <NamesContext.Provider value={names}>
    <MembersContext.Provider value={members}>
    <RequestsContext.Provider value={requestsApi}>
    <HistoryContext.Provider value={historyApi}>
    <div className="flex min-h-screen flex-col md:flex-row">
      <Sidebar
        page={page}
        account={account}
        counts={{ replies: waiting(repliesApi.replies).length }}
        bell={<Notifications notices={notices} seenAt={seenAt} onSeen={markSeen} onOpen={openLead} photos={avatars.urls} offerAlerts={push.state === 'off' || push.state === 'install'} />}
        // The dashboard already says the next call and this month, so the sidebar leaves them out there.
        summary={loaded && !home && <SidebarSummary leads={leads} me={session.user.email ?? null} onOpen={(l) => openLead(l.id)} />}
      />

      <main className="min-w-0 flex-1 px-4 pb-28 pt-4 md:px-8 md:pb-14 md:pt-7">
        <div className="mx-auto max-w-[1120px] [view-transition-name:page]">
          {/* With a lead open, the message shows in its window instead, where it can be seen. */}
          {error && !open && <ErrorBanner message={error} onDismiss={clearError} className="mb-4" />}

          {page === 'profile' ? (
            <Profile email={session.user.email ?? ''} onName={setMyName} others={others} urls={avatars.urls} onUpload={avatars.upload} onRemove={avatars.remove} />
          ) : page === 'settings' ? (
            <Settings
              prefs={prefs}
              onChange={changePrefs}
              theme={themeChoice}
              onTheme={chooseTheme}
              email={session.user.email ?? ''}
              onSignOut={() => void signOut()}
              push={push}
            />
          ) : home ? (
            <>
              <Welcome email={session.user.email ?? ''} leads={leads} updates={updates} loaded={loaded} onOpen={(l) => openLead(l.id)} />
              <div className="mt-8">
                <Overview
                    loaded={loaded}
                    hidden={prefs.hidden}
                    leads={leads}
                    updates={updates}
                    onOpen={(l) => openLead(l.id)}
                    onAdd={() => navigate(pathFor('leads', thisMonth), { state: { adding: true } })}
                    onSeeLeads={() => navigate('/leads')}
                />
              </div>
            </>
          ) : page === 'website' ? (
            <Website snapshots={siteApi.snapshots} leads={leads} onSave={siteApi.save} error={siteApi.error} onDismissError={siteApi.clearError} />
          ) : page === 'competitors' ? (
            <Competitors competitors={rivalsApi.competitors} changes={rivalsApi.changes} loaded={rivalsApi.loaded} onSave={rivalsApi.save} error={rivalsApi.error} onDismissError={rivalsApi.clearError} />
          ) : page === 'replies' ? (
            <Replies
              replies={repliesApi.replies}
              leads={leads}
              updates={updates}
              onOpen={openLead}
              onHandle={repliesApi.handle}
              onLink={repliesApi.link}
              onAddUpdate={addUpdate}
              error={repliesApi.error}
              onDismissError={repliesApi.clearError}
            />
          ) : page === 'activity' ? (
            <Activity leads={leads} onOpen={openLead} />
          ) : page === 'months' ? (
            <AllMonths loaded={loaded} leads={leads} onPick={(m) => navigate(pathFor('leads', m))} />
          ) : page === 'bonus' ? (
            <BonusPage loaded={loaded} leads={leads} onUpdate={update} onOpen={openLead} />
          ) : (
            <LeadsPage
              loaded={loaded}
              month={month}
              onMonth={(m) => navigate(pathFor('leads', m), { replace: true, keepScroll: true })}
              adding={adding}
              onAdd={add}
              leads={leads}
              updates={updates}
              me={session.user.email ?? null}
              onOpen={openLead}
              onUpdate={update}
            />
          )}
        </div>
      </main>

      {open && (
        <LeadDialog
          lead={open}
          entries={updates.filter((u) => u.leadId === open.id)}
          onClose={closeLead}
          error={error}
          onDismissError={clearError}
          onUpdate={update}
          onRemove={removeLead}
          onAddUpdate={addUpdate}
          onEditUpdate={editUpdate}
          onRemoveUpdate={removeUpdate}
        />
      )}
      {gone && !leads.some((l) => l.id === gone.id) && (
        <UndoDelete
          name={gone.name}
          onUndo={undoable ? async () => { await restore(undoable); setGone(null) } : null}
          onDismiss={() => setGone(null)}
        />
      )}
    </div>
    </HistoryContext.Provider>
    </RequestsContext.Provider>
    </MembersContext.Provider>
    </NamesContext.Provider>
    </TeamContext.Provider>
  )
}
