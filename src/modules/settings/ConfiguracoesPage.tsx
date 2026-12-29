import { useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'

type StoreSettings = {
  id: number
  store_name: string
  document: string
  phone: string
  email: string
  address: string
  city: string
  state: string
  postal_code: string
  updated_at?: string
}

const emptySettings: StoreSettings = {
  id: 1, store_name: 'Adega Santa Inês', document: '', phone: '', email: '',
  address: '', city: '', state: '', postal_code: ''
}

const fields: { key: keyof StoreSettings; label: string; type?: string; span?: boolean }[] = [
  { key: 'store_name', label: 'Nome do estabelecimento', span: true },
  { key: 'document', label: 'CNPJ' },
  { key: 'phone', label: 'Telefone / WhatsApp' },
  { key: 'email', label: 'E-mail', type: 'email' },
  { key: 'address', label: 'Endereço', span: true },
  { key: 'city', label: 'Cidade' },
  { key: 'state', label: 'Estado' },
  { key: 'postal_code', label: 'CEP' }
]

export default function ConfiguracoesPage() {
  const { role } = useAuth()
  const [settings, setSettings] = useState<StoreSettings>(emptySettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const isAdmin = role === 'admin'

  useEffect(() => {
    let mounted = true
    async function load() {
      if (!supabase) { setError('Supabase não está configurado.'); setLoading(false); return }
      const { data, error: loadError } = await supabase.from('store_settings').select('*').eq('id', 1).maybeSingle()
      if (!mounted) return
      if (loadError) setError(loadError.message)
      else if (data) setSettings(data as StoreSettings)
      setLoading(false)
    }
    void load()
    return () => { mounted = false }
  }, [])

  function update(key: keyof StoreSettings, value: string) {
    setSettings(current => ({ ...current, [key]: value }))
    setMessage('')
  }

  async function save(event: React.FormEvent) {
    event.preventDefault()
    if (!supabase || !isAdmin) return
    setSaving(true); setError(''); setMessage('')
    const payload = {
      id: 1,
      store_name: settings.store_name.trim(),
      document: settings.document.trim(),
      phone: settings.phone.trim(),
      email: settings.email.trim(),
      address: settings.address.trim(),
      city: settings.city.trim(),
      state: settings.state.trim().toUpperCase(),
      postal_code: settings.postal_code.trim()
    }
    const { error: saveError } = await supabase.from('store_settings').upsert(payload, { onConflict: 'id' })
    setSaving(false)
    if (saveError) setError(saveError.message)
    else { setSettings(current => ({ ...current, ...payload })); setMessage('Configurações salvas com sucesso.') }
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">ADMINISTRAÇÃO</span><h1>Configurações</h1><p>Dados gerais do estabelecimento e informações compartilhadas da Gestão.</p></div></div>
    {error && <div className="form-error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}
    {message && <div className="notice" role="status" style={{ marginBottom: 16 }}>{message}</div>}
    <section className="panel" style={{ maxWidth: 900 }}>
      <div className="panel-heading"><div><h2>Dados da adega</h2><p>Essas informações ficam salvas no Supabase e são compartilhadas pelos usuários.</p></div><span className="role-pill">{isAdmin ? 'Administrador' : 'Somente leitura'}</span></div>
      {loading ? <p style={{ color: '#8794aa' }}>Carregando configurações…</p> : <form onSubmit={save}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 14, marginTop: 20 }}>
          {fields.map(field => <label key={field.key} style={{ display: 'grid', gap: 7, gridColumn: field.span ? '1 / -1' : undefined, color: '#aab6c9', fontSize: 12 }}>
            {field.label}
            <input type={field.type ?? 'text'} value={String(settings[field.key] ?? '')} disabled={!isAdmin} onChange={e => update(field.key, e.target.value)} maxLength={field.key === 'store_name' ? 120 : 180} style={{ width: '100%', border: '1px solid #35435c', borderRadius: 8, background: '#0d1525', color: '#fff', padding: 12, outline: 'none' }} />
          </label>)}
        </div>
        {isAdmin ? <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}><button className="primary-button" type="submit" disabled={saving}>{saving ? 'Salvando…' : 'Salvar configurações'}</button></div> : <p style={{ color: '#8794aa', fontSize: 12, marginTop: 18 }}>Somente administradores podem alterar essas informações. Você pode consultá-las nesta tela.</p>}
      </form>}
    </section>
    <section className="panel" style={{ maxWidth: 900, marginTop: 16 }}>
      <h2>Controle de acesso</h2>
      <p style={{ color: '#8794aa', fontSize: 12, lineHeight: 1.6, marginBottom: 0 }}>O cadastro e as permissões de usuários continuam sendo administrados no módulo <strong>Usuários</strong>. Esta tela não altera cargos, senhas ou permissões de acesso.</p>
    </section>
  </>
}
