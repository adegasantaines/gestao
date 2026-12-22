import { Navigate, Outlet } from 'react-router-dom'
import { useAuth } from './AuthProvider'

export function ProtectedRoute({ adminOnly = false }: { adminOnly?: boolean }) {
  const { session, role, loading } = useAuth()
  if (loading) return <div className="screen-message">Carregando sessão…</div>
  if (!session) return <Navigate to="/login" replace />
  if (!role) return <div className="screen-message">Seu usuário ainda não possui um perfil de acesso. Solicite ao administrador.</div>
  if (adminOnly && role !== 'admin') return <Navigate to="/" replace />
  return <Outlet />
}
