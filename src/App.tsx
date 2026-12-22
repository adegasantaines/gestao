import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { ProtectedRoute } from './auth/ProtectedRoute'
import { AppLayout } from './components/AppLayout'
import DashboardPage from './modules/dashboard/DashboardPage'
import PdvPage from './modules/pdv/PdvPage'
import ProductsPage from './modules/products/ProductsPage'
import CategoriesPage from './modules/categories/CategoriesPage'
import StockPage from './modules/stock/StockPage'
import MovimentacoesPage from './modules/movements/MovimentacoesPage'
import ComprasPage from './modules/purchases/ComprasPage'
import FornecedoresPage from './modules/suppliers/FornecedoresPage'
import FinanceiroPage from './modules/finance/FinanceiroPage'
import DeliveryPage from './modules/delivery/DeliveryPage'
import RelatoriosPage from './modules/reports/RelatoriosPage'
import UsuariosPage from './modules/users/UsuariosPage'
import ConfiguracoesPage from './modules/settings/ConfiguracoesPage'
import { supabase, isSupabaseConfigured } from './lib/supabase'
import { useState } from 'react'

function LoginPage() {
  const { session, loading } = useAuth()
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [error,setError] = useState('')
  const [busy,setBusy] = useState(false)
  if (loading) return <div className="screen-message">Carregando…</div>
  if (session) return <Navigate to="/" replace/>
  async function login(e: React.FormEvent) {
    e.preventDefault(); setError('')
    if (!supabase) return setError('Configure as variáveis do Supabase no arquivo .env.local.')
    setBusy(true)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    setBusy(false)
    if (error) setError('Não foi possível entrar. Verifique suas credenciais.')
  }
  return <div className="login-screen"><form className="login-card" onSubmit={login}><div className="brand-mark large">ASI</div><span className="eyebrow">ADEGA SANTA INÊS</span><h1>Acessar gestão</h1><p>Entre com seu usuário autorizado.</p>{!isSupabaseConfigured && <div className="form-warning">Supabase não configurado. Copie .env.example para .env.local e preencha as credenciais públicas do projeto.</div>}<label>E-mail<input type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label>Senha<input type="password" value={password} onChange={e=>setPassword(e.target.value)} required/></label>{error && <div className="form-error">{error}</div>}<button className="primary-button" disabled={busy}>{busy?'Entrando…':'Entrar'}</button></form></div>
}
function RouteTree() {
  return <Routes>
    <Route path="/login" element={<LoginPage/>}/>
    <Route element={<ProtectedRoute/>}><Route element={<AppLayout/>}>
      <Route index element={<DashboardPage/>}/><Route path="pdv" element={<PdvPage/>}/>
      <Route path="products" element={<ProductsPage/>}/><Route path="categories" element={<CategoriesPage/>}/>
      <Route path="stock" element={<StockPage/>}/><Route path="movements" element={<MovimentacoesPage/>}/>
      <Route path="purchases" element={<ComprasPage/>}/><Route path="suppliers" element={<FornecedoresPage/>}/>
      <Route path="finance" element={<FinanceiroPage/>}/><Route path="delivery" element={<DeliveryPage/>}/>
      <Route path="reports" element={<RelatoriosPage/>}/><Route path="users" element={<UsuariosPage/>}/>
      <Route path="settings" element={<ConfiguracoesPage/>}/>
    </Route></Route>
    <Route path="*" element={<Navigate to="/" replace/>}/>
  </Routes>
}
export default function App() { return <AuthProvider><RouteTree/></AuthProvider> }
