import { createContext, useContext, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

type Role = 'admin' | 'operador' | null
type AuthContextValue = { session: Session | null; role: Role; loading: boolean }
const AuthContext = createContext<AuthContextValue>({ session: null, role: null, loading: true })

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<Role>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!supabase || !isSupabaseConfigured) { setLoading(false); return }
    let active = true
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return
      setSession(data.session)
      if (data.session) await loadRole(data.session.user.id)
      setLoading(false)
    })
    const { data: listener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      if (!nextSession) { setRole(null); setLoading(false) }
      else { setLoading(true); void loadRole(nextSession.user.id).finally(() => setLoading(false)) }
    })
    return () => { active = false; listener.subscription.unsubscribe() }
  }, [])

  async function loadRole(userId: string) {
    if (!supabase) return
    const { data } = await supabase.from('profiles').select('roles(name)').eq('id', userId).maybeSingle()
    const joined = data as unknown as { roles?: { name?: string } | null } | null
    setRole(joined?.roles?.name === 'admin' ? 'admin' : joined?.roles?.name === 'operador' ? 'operador' : null)
  }

  return <AuthContext.Provider value={{ session, role, loading }}>{children}</AuthContext.Provider>
}
export const useAuth = () => useContext(AuthContext)
