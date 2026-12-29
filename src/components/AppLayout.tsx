import { NavLink, Outlet } from 'react-router-dom'
import { LayoutDashboard, ShoppingCart, Package, Boxes, Truck, Bike, Wallet, ChartNoAxesCombined, Users, Settings, LogOut, Wifi, WifiOff } from 'lucide-react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { useOnlineStatus } from '../hooks/useOnlineStatus'

const links = [
  { to: '/', label: 'Visão geral', icon: LayoutDashboard },
  { to: '/pdv', label: 'Frente de caixa', icon: ShoppingCart },
  { to: '/products', label: 'Produtos', icon: Package },
  { to: '/stock', label: 'Estoque', icon: Boxes },
  { to: '/purchases', label: 'Compras', icon: Truck },
  { to: '/delivery', label: 'Delivery', icon: Bike },
  { to: '/finance', label: 'Financeiro', icon: Wallet },
  { to: '/reports', label: 'Relatórios', icon: ChartNoAxesCombined },
  { to: '/users', label: 'Usuários', icon: Users },
  { to: '/settings', label: 'Configurações', icon: Settings }
]
export function AppLayout() {
  const { role, session } = useAuth()
  const online = useOnlineStatus()
  async function logout() { await supabase?.auth.signOut() }
  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark">ASI</div><div><strong>Adega Santa Inês</strong><small>PAINEL DE GESTÃO</small></div></div>
      <nav>{links.map(({ to, label, icon: Icon }) => <NavLink key={to} to={to} end={to === '/'} aria-label={label} title={label}><Icon size={18}/><span>{label}</span></NavLink>)}</nav>
      <div className="sidebar-bottom"><span className="role-pill">{role ?? 'sem perfil'}</span><button className="logout" onClick={logout}><LogOut size={17}/> Sair</button></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div><span className="eyebrow">OPERAÇÃO</span><strong>Painel administrativo</strong></div><div className={`connection ${online ? 'online' : 'offline'}`}>{online ? <Wifi size={16}/> : <WifiOff size={16}/>} {online ? 'Conectado' : 'Sem conexão'}<span className="user-email">{session?.user.email}</span></div></header>
      {!online && <div className="offline-banner">Você está offline. Consultas locais podem estar indisponíveis e vendas ficam bloqueadas até a conexão voltar.</div>}
      <section className="page-content"><Outlet/></section>
    </main>
  </div>
}
