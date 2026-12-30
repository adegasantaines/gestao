import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, Search, Trash2, Save, CheckCircle, RefreshCw } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'

type Product = { id: string; sku: string | null; name: string; cost_price: number; active: boolean }
type Item = { product_id: string; name: string; quantity: number; unit_cost: number; previous_cost: number; update_cost: boolean }
type Purchase = { id: string; supplier_name: string | null; invoice_number: string | null; purchased_at: string; status: string; total: number; created_at: string }
const money = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const today = new Date().toISOString().slice(0, 10)

export default function ComprasPage() {
  const { role } = useAuth()
  const allowed = role === 'admin' || role === 'estoque'
  const [products, setProducts] = useState<Product[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [supplier, setSupplier] = useState('')
  const [invoice, setInvoice] = useState('')
  const [date, setDate] = useState(today)
  const [items, setItems] = useState<Item[]>([])
  const [query, setQuery] = useState('')
  const [selectedProductId, setSelectedProductId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [attachment, setAttachment] = useState<File | null>(null)
  const total = useMemo(() => items.reduce((s, i) => s + i.quantity * i.unit_cost, 0), [items])
  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const [p, h] = await Promise.all([
      supabase.from('products').select('id,sku,name,cost_price,active').eq('active', true).order('name'),
      supabase.from('purchases').select('id,supplier_name,invoice_number,purchased_at,status,total,created_at').order('created_at', { ascending: false }).limit(100)
    ])
    if (p.error || h.error) setError(p.error?.message || h.error?.message || 'Falha ao carregar compras.')
    else { setProducts((p.data ?? []) as Product[]); setPurchases((h.data ?? []) as Purchase[]) }
    setLoading(false)
  }, [])
  useEffect(() => { void load() }, [load])
  const matches = useMemo(() => products.filter(p => `${p.name} ${p.sku ?? ''}`.toLowerCase().includes(query.toLowerCase())).slice(0, 12), [products, query])
  function addProduct(p: Product) {
    setItems(old => { const found = old.find(i => i.product_id === p.id); return found ? old.map(i => i.product_id === p.id ? { ...i, quantity: i.quantity + 1 } : i) : [...old, { product_id: p.id, name: p.name, quantity: 1, unit_cost: Number(p.cost_price || 0), previous_cost: Number(p.cost_price || 0), update_cost: false }] })
    setQuery('')
    setSelectedProductId('')
  }
  function changeItem(id: string, patch: Partial<Item>) { setItems(old => old.map(i => i.product_id === id ? { ...i, ...patch } : i)) }
  async function savePurchase(confirm: boolean) {
    if (!supabase || !allowed) return
    if (!items.length || items.some(i => !Number.isInteger(i.quantity) || i.quantity <= 0 || !Number.isFinite(i.unit_cost) || i.unit_cost < 0)) { setError('Adicione produtos e confira quantidades e custos.'); return }
    setSaving(true); setError(''); setNotice('')
    let attachmentPath: string | null = null
    if (attachment) {
      const safe = attachment.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const path = `${crypto.randomUUID()}-${safe}`
      const upload = await supabase.storage.from('purchase-invoices').upload(path, attachment, { upsert: false })
      if (upload.error) { setSaving(false); setError(`Não foi possível anexar a nota: ${upload.error.message}. Verifique se a migration foi aplicada.`); return }
      attachmentPath = path
    }
    const created = await supabase.from('purchases').insert({ supplier_name: supplier.trim() || null, invoice_number: invoice.trim() || null, purchased_at: date, status: 'rascunho', total, attachment_path: attachmentPath }).select('id').single()
    if (created.error || !created.data) { setSaving(false); setError(created.error?.message || 'Não foi possível criar a compra.'); return }
    const rows = items.map(i => ({ purchase_id: created.data.id, product_id: i.product_id, quantity: i.quantity, unit_cost: i.unit_cost, previous_unit_cost: i.previous_cost, update_product_cost: i.update_cost }))
    const inserted = await supabase.from('purchase_items').insert(rows)
    if (inserted.error) {
      await supabase.from('purchases').delete().eq('id', created.data.id)
      setSaving(false); setError(`Falha ao gravar itens: ${inserted.error.message}`); return
    }
    if (confirm) {
      const result = await supabase.rpc('confirm_purchase', { p_purchase_id: created.data.id })
      if (result.error) { setSaving(false); setError(`Compra salva como rascunho, mas não foi confirmada: ${result.error.message}`); await load(); return }
    }
    setSupplier(''); setInvoice(''); setDate(today); setItems([]); setAttachment(null)
    setNotice(confirm ? 'Compra confirmada e entrada registrada no estoque.' : 'Rascunho salvo. O estoque não foi alterado.')
    setSaving(false); await load()
  }
  async function confirmExisting(id: string) {
    if (!supabase || !allowed || !window.confirm('Confirmar esta compra? A entrada será registrada no estoque.')) return
    setSaving(true); setError('')
    const result = await supabase.rpc('confirm_purchase', { p_purchase_id: id })
    setSaving(false)
    if (result.error) setError(result.error.message)
    else { setNotice('Compra confirmada e estoque atualizado.'); await load() }
  }
  return <>
    <div className="page-heading"><div><span className="eyebrow">ENTRADAS DE MERCADORIAS</span><h1>Compras</h1><p>Registre compras, confira custos e dê entrada no estoque.</p></div><button className="secondary-button" onClick={() => void load()}><RefreshCw size={15}/> Atualizar</button></div>
    {!allowed && <div className="form-warning page-alert">Apenas usuários com perfil admin ou estoque podem registrar e confirmar compras.</div>}
    {error && <div className="form-error page-alert">{error}</div>}{notice && <div className="success-message page-alert">{notice}</div>}
    <section className="panel" style={{ marginBottom: 18 }}>
      <div className="panel-heading"><div><h2>Nova compra</h2><p>Informe os dados e adicione os produtos recebidos.</p></div></div>
      <div className="form-grid" style={{ marginTop: 18 }}>
        <label>Fornecedor<input value={supplier} onChange={e => setSupplier(e.target.value)} placeholder="Nome do fornecedor" /></label>
        <label>Número da nota<input value={invoice} onChange={e => setInvoice(e.target.value)} placeholder="Opcional" /></label>
        <label>Data da compra<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
        <label style={{ gridColumn: '1 / -1' }}>Anexar nota fiscal (PDF, JPG, PNG ou WEBP; até 15 MB)
          <input type="file" accept="application/pdf,image/jpeg,image/png,image/webp" onChange={e => setAttachment(e.target.files?.[0] ?? null)} />
          {attachment && <span className="form-hint">Arquivo selecionado: {attachment.name} ({(attachment.size / 1024 / 1024).toFixed(2)} MB) <button type="button" className="text-button" onClick={() => setAttachment(null)}>Remover anexo</button></span>}
        </label>
      </div>
      <div className="toolbar" style={{ marginTop: 18 }}>
        <div className="search-field"><Search size={16}/><input value={query} onChange={e => { setQuery(e.target.value); setSelectedProductId('') }} placeholder="Filtrar produtos por nome ou SKU..." /></div>
        <select aria-label="Selecionar produto para adicionar à compra" value={selectedProductId} onChange={e => setSelectedProductId(e.target.value)} style={{ minWidth: 240, flex: 1 }}>
          <option value="">Selecione um produto ({matches.length} encontrados)</option>
          {matches.map(p => <option key={p.id} value={p.id}>{p.name}{p.sku ? ` — ${p.sku}` : ''} · ${money(Number(p.cost_price))}</option>)}
        </select>
        <button type="button" className="secondary-button" disabled={!selectedProductId} onClick={() => { const product = products.find(p => p.id === selectedProductId); if (product) addProduct(product) }}><Plus size={14}/> Adicionar produto</button>
      </div>
      {query && !matches.length && <div className="table-empty">Nenhum produto ativo encontrado para essa busca.</div>}
      <div className="table-wrap" style={{ marginTop: 15 }}><table className="data-table"><thead><tr><th>Produto</th><th>Qtd.</th><th>Custo unitário</th><th>Subtotal</th><th>Atualizar custo?</th><th></th></tr></thead><tbody>{items.map(i => <tr key={i.product_id}><td><strong>{i.name}</strong><small>Custo atual: {money(i.previous_cost)}</small></td><td><input aria-label="Quantidade" type="number" min="1" step="1" value={i.quantity} style={{ width: 75 }} onChange={e => changeItem(i.product_id, { quantity: Number(e.target.value) })}/></td><td><input aria-label="Custo unitário" type="number" min="0" step="0.01" value={i.unit_cost} style={{ width: 110 }} onChange={e => changeItem(i.product_id, { unit_cost: Number(e.target.value) })}/></td><td>{money(i.quantity * i.unit_cost)}</td><td><input type="checkbox" checked={i.update_cost} onChange={e => changeItem(i.product_id, { update_cost: e.target.checked })}/></td><td><button className="icon-button danger-action" title="Remover" onClick={() => setItems(old => old.filter(x => x.product_id !== i.product_id))}><Trash2 size={15}/></button></td></tr>)}</tbody></table>{!items.length && <div className="table-empty"><strong>Nenhum produto adicionado</strong><span>Use a busca acima para incluir os itens da compra.</span></div>}</div>
      <div className="pdv-total"><span>Total da compra</span><strong>{money(total)}</strong></div>
      <div className="form-actions"><button type="button" className="secondary-button" disabled={!allowed || saving || !items.length} onClick={() => void savePurchase(false)}><Save size={15}/> Salvar rascunho</button><button type="button" className="primary-button" disabled={!allowed || saving || !items.length} onClick={() => { if (window.confirm('Confirmar a compra e registrar a entrada dos produtos no estoque?')) void savePurchase(true) }}><CheckCircle size={15}/> {saving ? 'Salvando…' : 'Salvar e confirmar'}</button></div>
      <p className="form-hint">Rascunhos não alteram o estoque. Marque “Atualizar custo?” somente quando aprovar o novo custo do produto. A confirmação registra a entrada uma única vez.</p>
    </section>
    <section className="panel"><div className="panel-heading"><div><h2>Histórico de compras</h2><p>Últimas 100 compras registradas.</p></div></div>{loading ? <div className="table-empty">Carregando…</div> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Data</th><th>Fornecedor</th><th>Nota</th><th>Total</th><th>Status</th><th>Ação</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id}><td>{new Date(`${p.purchased_at}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{p.supplier_name || '—'}</td><td>{p.invoice_number || '—'}</td><td>{money(Number(p.total))}</td><td><span className={`status-pill ${p.status === 'confirmada' ? 'success' : 'warning'}`}>{p.status}</span></td><td>{p.status !== 'confirmada' && allowed ? <button className="secondary-button" disabled={saving} onClick={() => void confirmExisting(p.id)}>Confirmar</button> : '—'}</td></tr>)}</tbody></table>{!purchases.length && <div className="table-empty">Nenhuma compra cadastrada.</div>}</div>}</section>
  </>
}
