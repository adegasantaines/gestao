import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { LayoutDashboard, ShoppingCart, Package, Boxes, Truck, Bike, Wallet, ChartNoAxesCombined, Users, Settings, LogOut, Wifi, WifiOff, Sun, Moon, Download, Share } from 'lucide-react'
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
  const location = useLocation()
  const online = useOnlineStatus()
  const [installPrompt, setInstallPrompt] = useState<any>(null)
  const [showInstallHelp, setShowInstallHelp] = useState(false)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return localStorage.getItem('asi-theme') === 'dark' ? 'dark' : 'light' }
    catch { return 'light' }
  })

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault()
      setInstallPrompt(event as any)
    }
    const onInstalled = () => { setInstallPrompt(null); setShowInstallHelp(false) }
    window.addEventListener('beforeinstallprompt', onBeforeInstall)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  async function installApp() {
    if (installPrompt) {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice?.outcome === 'accepted') setInstallPrompt(null)
      return
    }
    setShowInstallHelp(true)
  }

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('asi-theme', theme) } catch { /* storage may be unavailable */ }
  }, [theme])

  async function logout() { await supabase?.auth.signOut() }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand">
        <img className="brand-logo" src={`${import.meta.env.BASE_URL}brand-mark.png`} alt="Adega Santa Inês" />
        <div><strong>Adega Santa Inês</strong><small>PAINEL DE GESTÃO</small></div>
      </div>
      <nav aria-label="Navegação principal">{links.map(({ to, label, icon: Icon }) =>
        <NavLink key={to} to={to} end={to === '/'} aria-label={label} title={label} className={({isActive}) => `${isActive ? 'active ' : ''}${to === '/delivery' ? 'delivery-nav-link' : ''}`}>
          <Icon size={18}/><span>{label}</span>
        </NavLink>
      )}</nav>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <div className="topbar-title"><span className="eyebrow">OPERAÇÃO</span><strong>Painel administrativo</strong></div>
        <div className="topbar-actions">
          <span className={`connection ${online ? 'online' : 'offline'}`}>{online ? <Wifi size={16}/> : <WifiOff size={16}/>} {online ? 'Conectado' : 'Sem conexão'}</span>
          <span className="role-pill top-role">{role ?? "sem perfil"}</span><span className="user-email">{session?.user.email}</span>
          <NavLink to="/delivery" className="topbar-delivery"><Bike size={17}/> <span>Delivery</span></NavLink>
          <button className="install-app-button" type="button" onClick={installApp} title="Instalar Gestão no celular" aria-label="Instalar Gestão no celular"><Download size={17}/><span>Instalar app</span></button>
          <button className="theme-toggle" type="button" onClick={() => setTheme(current => current === 'light' ? 'dark' : 'light')} aria-label={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'} title={theme === 'light' ? 'Ativar tema escuro' : 'Ativar tema claro'}>
            {theme === 'light' ? <Moon size={17}/> : <Sun size={17}/>}<span>{theme === 'light' ? 'Escuro' : 'Claro'}</span>
          </button>
          <button className="top-logout" type="button" onClick={logout} title="Sair do sistema" aria-label="Sair do sistema"><LogOut size={17}/><span>Sair</span></button>
        </div>
      </header>
      {showInstallHelp && <div className="install-help-backdrop" role="presentation" onClick={() => setShowInstallHelp(false)}><section className="install-help" role="dialog" aria-modal="true" aria-labelledby="install-help-title" onClick={event => event.stopPropagation()}><button className="install-help-close" type="button" onClick={() => setShowInstallHelp(false)} aria-label="Fechar">×</button><div className="install-help-icon"><Download size={24}/></div><h2 id="install-help-title">Instalar Gestão no celular</h2><p>Adicione um atalho na tela inicial para abrir a Adega Gestão rapidamente, como um aplicativo.</p><div className="install-help-steps"><strong><Share size={16}/> No iPhone (Safari)</strong><span>1. Toque em Compartilhar <Share size={14}/> na barra do Safari.</span><span>2. Role e escolha “Adicionar à Tela de Início”.</span><span>3. Toque em “Adicionar”.</span><strong> No Android (Chrome)</strong><span>Abra o menu ⋮ e escolha “Instalar app” ou “Adicionar à tela inicial”.</span></div><button className="primary-button" type="button" onClick={() => setShowInstallHelp(false)}>Entendi</button></section></div>}
      {!online && <div className="offline-banner">Você está offline. Consultas locais podem estar indisponíveis e vendas ficam bloqueadas até a conexão voltar.</div>}
      <section className="page-content" key={location.pathname}><div className="route-enter"><Outlet/></div></section>
    </main>
  </div>
}
