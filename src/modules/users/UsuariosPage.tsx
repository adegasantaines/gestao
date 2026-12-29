import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'

type UserRole = 'admin' | 'caixa' | 'estoque' | 'financeiro'
type Profile = { id: string; full_name: string; role: string; active: boolean; created_at: string }
type UserRow = Profile & { email: string }

const roles: { value: UserRole; label: string }[] = [
  { value: 'admin', label: 'Administrador' },
  { value: 'caixa', label: 'Caixa' },
  { value: 'estoque', label: 'Estoque' },
  { value: 'financeiro', label: 'Financeiro' }
]

export default function UsuariosPage() {
  const { role, session } = useAuth()
  const [users, setUsers] = useState<UserRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newRole, setNewRole] = useState<UserRole>('caixa')

  const load = useCallback(async () => {
    if (!supabase) return
    setLoading(true); setError('')
    const { data, error: invokeError } = await supabase.functions.invoke('admin-users', { body: { action: 'list' } })
    if (invokeError) setError(invokeError.message)
    else if (data?.error) setError(data.error)
    else setUsers((data?.users ?? []) as UserRow[])
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  async function run(body: Record<string, unknown>) {
    if (!supabase) return
    setBusy(true); setError(''); setMessage('')
    const { data, error: invokeError } = await supabase.functions.invoke('admin-users', { body })
    setBusy(false)
    if (invokeError || data?.error) { setError(data?.error ?? invokeError?.message ?? 'Não foi possível concluir.'); return false }
    setMessage(data?.message ?? 'Operação concluída.')
    await load()
    return true
  }

  async function createUser(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 8) { setError('A senha precisa ter pelo menos 8 caracteres.'); return }
    const ok = await run({ action: 'create', full_name: name.trim(), email: email.trim(), password, role: newRole })
    if (ok) { setName(''); setEmail(''); setPassword(''); setNewRole('caixa') }
  }

  if (role !== 'admin') return <><div className="page-heading"><div><span className="eyebrow">ADMINISTRAÇÃO</span><h1>Usuários</h1><p>Gerenciamento restrito a administradores.</p></div></div><section className="panel"><p>Somente administradores podem gerenciar usuários.</p></section></>

  return <>
    <div className="page-heading"><div><span className="eyebrow">ADMINISTRAÇÃO</span><h1>Usuários</h1><p>Cadastre pessoas e controle os acessos à Gestão.</p></div></div>
    {error && <div className="notice" role="alert">{error}</div>}
    {message && <div className="notice" role="status">{message}</div>}
    <section className="panel" style={{ marginBottom: 18 }}>
      <h2>Novo usuário</h2>
      <p style={{ color: '#8794aa', fontSize: 12 }}>A conta será criada no Supabase Auth. A senha não será exibida depois do cadastro.</p>
      <form onSubmit={createUser} className="user-form">
        <label>Nome completo<input value={name} onChange={e => setName(e.target.value)} required maxLength={120} /></label>
        <label>E-mail<input type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label>
        <label>Senha inicial<input type="password" value={password} onChange={e => setPassword(e.target.value)} minLength={8} required autoComplete="new-password" /></label>
        <label>Perfil<select value={newRole} onChange={e => setNewRole(e.target.value as UserRole)}>{roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></label>
        <button className="primary-button" disabled={busy}>{busy ? 'Salvando…' : 'Cadastrar usuário'}</button>
      </form>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>Usuários cadastrados</h2><p>Ative, bloqueie ou altere o perfil de acesso.</p></div><button className="secondary-button" onClick={() => void load()} disabled={loading}>Atualizar</button></div>
      {loading ? <p>Carregando usuários…</p> : users.length === 0 ? <p>Nenhum usuário encontrado.</p> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Status</th><th>Ações</th></tr></thead><tbody>
        {users.map(u => <tr key={u.id}><td>{u.full_name}</td><td>{u.email}</td><td><select aria-label={'Perfil de '+u.full_name} value={u.role} disabled={busy || u.id === session?.user.id} onChange={e => void run({ action: 'update', user_id: u.id, role: e.target.value })}>{roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}</select></td><td><span className={u.active ? 'status-active' : 'status-inactive'}>{u.active ? 'Ativo' : 'Inativo'}</span></td><td><button className="secondary-button" disabled={busy || u.id === session?.user.id} onClick={() => void run({ action: 'update', user_id: u.id, active: !u.active })}>{u.active ? 'Desativar' : 'Ativar'}</button></td></tr>)}
      </tbody></table></div>}
      <p style={{ color: '#8794aa', fontSize: 11, marginTop: 14 }}>Por segurança, não é permitido alterar ou desativar a própria conta nesta tela.</p>
    </section>
  </>
}
