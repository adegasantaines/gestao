import { createContext, useContext, useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { isSupabaseConfigured, supabase } from '../lib/supabase'

/**
 * Perfis confirmados no banco atual (public.profiles.role).
 * A autorização definitiva continua sendo aplicada pelo RLS no PostgreSQL.
 */
export type Role = 'admin' | 'caixa' | 'estoque' | 'financeiro' | null

type AuthContextValue = {
  session: Session | null
  role: Role
  loading: boolean
}

const AuthContext = createContext<AuthContextValue>({
  session: null,
  role: null,
  loading: true
})

function normalizeRole(value: string | null): Role {
  if (value === 'admin' || value === 'caixa' || value === 'estoque' || value === 'financeiro') {
    return value
  }
  return null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [role, setRole] = useState<Role>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const client = supabase
    if (!client || !isSupabaseConfigured) {
      setLoading(false)
      return
    }

    let active = true

    const loadRole = async (userId: string) => {
      const { data, error } = await client
        .from('profiles')
        .select('role, active')
        .eq('id', userId)
        .maybeSingle()

      if (!active) return

      if (error || !data || !data.active) {
        setRole(null)
        return
      }

      setRole(normalizeRole(data.role))
    }

    const initialize = async () => {
      const { data, error } = await client.auth.getSession()
      if (!active) return

      const currentSession = error ? null : data.session
      setSession(currentSession)

      if (currentSession) {
        await loadRole(currentSession.user.id)
      } else {
        setRole(null)
      }

      if (active) setLoading(false)
    }

    void initialize()

    const { data: listener } = client.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return

      setSession(nextSession)

      if (!nextSession) {
        setRole(null)
        setLoading(false)
        return
      }

      setLoading(true)
      // Adia a consulta ao banco para fora do callback síncrono do Auth.
      setTimeout(() => {
        void loadRole(nextSession.user.id).finally(() => {
          if (active) setLoading(false)
        })
      }, 0)
    })

    return () => {
      active = false
      listener.subscription.unsubscribe()
    }
  }, [])

  return (
    <AuthContext.Provider value={{ session, role, loading }}>
      {children}
    </AuthContext.Provider>
  )
}

export const useAuth = () => useContext(AuthContext)
