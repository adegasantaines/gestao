import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, ClipboardList, Package, RefreshCw, Search } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { catalogProductTitle, catalogProductSubtitle } from '../products/catalogDetails'

type Product = { id: string; sku: string | null; name: string; min_stock: number; active: boolean; stock_control: boolean }
type StockRow = { id: string; sku: string | null; name: string; stock: number; min_stock: number; low_stock: boolean; active: boolean; stock_control: boolean }
type Movement = { id: string; product_id: string; movement_type: string; quantity: number; note: string | null; created_at: string }
const moneyQty = (n: number) => Number(n || 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
const dateTime = (s: string) => new Date(s).toLocaleString('pt-BR')

export default function StockPage() {
  const { role } = useAuth()
  const canEdit = role === 'admin' || role === 'estoque'
  const [products, setProducts] = useState<Product[]>([])
  const [balances, setBalances] = useState<StockRow[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('todos')
  const [kind, setKind] = useState<'entrada' | 'saida' | 'ajuste'>('entrada')
  const [productId, setProductId] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [note, setNote] = useState('')

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const [p, s, m] = await Promise.all([
      supabase.from('products').select('id,sku,name,min_stock,active,stock_control').order('name'),
      supabase.from('product_stock').select('id,stock'),
      supabase.from('stock_movements').select('id,product_id,movement_type,quantity,note,created_at').order('created_at', { ascending: false }).limit(30)
    ])
    const failure = p.error || s.error || m.error
    if (failure) setError(failure.message)
    else {
      const loadedProducts = (p.data ?? []) as Product[]
      const stockById = new Map<string, number>((s.data ?? []).map(row => [String(row.id), Number(row.stock ?? 0)] as const))
      setProducts(loadedProducts)
      setBalances(loadedProducts.map(product => { const balance = stockById.get(product.id) ?? 0; return { id: product.id, sku: product.sku, name: product.name, stock: balance, min_stock: product.min_stock, stock_control: product.stock_control, low_stock: balance > 0 && balance <= product.min_stock, active: product.active } }))
      setMovements((m.data ?? []) as Movement[])
      if (!productId && p.data?.length) setProductId(p.data[0].id)
    }
    setLoading(false)
  }, [productId])
  useEffect(() => { void load() }, [load])

  const visible = useMemo(() => balances.filter(row => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    const matches = !term || (row.name ?? '').toLocaleLowerCase('pt-BR').includes(term) || (row.sku ?? '').toLocaleLowerCase('pt-BR').includes(term)
    const balance = Number(row.stock ?? 0), minimum = Number(row.min_stock ?? 0)
    return matches && (filter === 'todos' || (filter === 'baixo' && balance > 0 && balance <= minimum) || (filter === 'zerado' && balance <= 0))
  }), [balances, search, filter])
  const lowCount = balances.filter(r => Number(r.stock ?? 0) > 0 && Number(r.stock ?? 0) <= Number(r.min_stock ?? 0)).length
  const zeroCount = balances.filter(r => Number(r.stock ?? 0) <= 0).length
  const totalUnits = balances.reduce((sum, r) => sum + Number(r.stock ?? 0), 0)
  const productNames = useMemo(() => Object.fromEntries(products.map(p => [p.id, catalogProductTitle(p.name, p.sku)])), [products])

  async function register(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || !canEdit) return
    const amount = Number(quantity.replace(',', '.'))
    if (!productId || !Number.isFinite(amount) || (kind === 'ajuste' ? amount < 0 : amount <= 0) || !Number.isInteger(amount)) { setError(kind === 'ajuste' ? 'Informe uma quantidade física inteira igual ou maior que zero.' : 'Escolha um produto e informe uma quantidade inteira maior que zero.'); return }
    const current = Number(balances.find(b => b.id === productId)?.stock ?? 0)
    if (kind === 'saida' && amount > current) { setError(`Estoque insuficiente. Saldo atual: ${moneyQty(current)}.`); return }
    if (kind === 'ajuste' && amount < 0) { setError('Informe a quantidade final como número positivo.'); return }
    const delta = kind === 'entrada' ? amount : kind === 'saida' ? -amount : amount - current
    if (delta === 0) { setError('A quantidade informada já corresponde ao saldo atual.'); return }
    if (current + delta < 0) { setError('O ajuste não pode deixar o estoque negativo.'); return }
    setSaving(true); setError(''); setNotice('')
    const result = await supabase.from('stock_movements').insert({ product_id: productId, movement_type: kind === 'saida' ? 'perda' : kind, quantity: delta, note: note.trim() || (kind === 'entrada' ? 'Entrada manual de estoque' : kind === 'saida' ? 'Saída manual de estoque' : 'Ajuste de inventário') })
    setSaving(false)
    if (result.error) { setError(`Não foi possível registrar a movimentação: ${result.error.message}`); return }
    setNotice(kind === 'entrada' ? 'Entrada registrada.' : kind === 'saida' ? 'Saída registrada.' : 'Ajuste de inventário registrado.')
    setQuantity('1'); setNote(''); await load()
  }

  return <>
    <div className="page-heading"><div><span className="eyebrow">OPERAÇÃO DE LOJA</span><h1>Estoque</h1><p>Consulte saldos e registre entradas, saídas e ajustes de inventário.</p></div><button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={16}/> Atualizar</button></div>
    {error && <div className="form-error page-alert">{error}</div>}{notice && <div className="success-message page-alert">{notice}</div>}
    <div className="metric-grid">
      <article className="metric-card"><div className="metric-top">Produtos no estoque <span className="metric-icon"><Package size={17}/></span></div><strong className="metric-value">{balances.length}</strong><small>Produtos cadastrados no saldo</small></article>
      <article className="metric-card"><div className="metric-top">Unidades disponíveis <span className="metric-icon"><ClipboardList size={17}/></span></div><strong className="metric-value">{moneyQty(totalUnits)}</strong><small>Soma dos saldos atuais</small></article>
      <article className="metric-card"><div className="metric-top">Estoque baixo <span className="metric-icon"><ArrowDownToLine size={17}/></span></div><strong className="metric-value">{lowCount}</strong><small>Acima de zero e no mínimo</small></article>
      <article className="metric-card"><div className="metric-top">Sem estoque <span className="metric-icon"><Package size={17}/></span></div><strong className="metric-value">{zeroCount}</strong><small>Saldo igual ou menor que zero</small></article>
    </div>
    <section className="panel" style={{ marginTop: 16 }}>
      <div className="panel-heading"><div><h2>Saldo por produto</h2><p>Pesquise por nome ou código e acompanhe o estoque mínimo.</p></div></div>
      <div className="toolbar" style={{ margin: '16px 0' }}><label className="search-field"><Search size={16}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar por nome ou código..." /></label><select value={filter} onChange={e => setFilter(e.target.value)}><option value="todos">Todos os saldos</option><option value="baixo">Estoque baixo</option><option value="zerado">Sem estoque</option></select></div>
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Produto</th><th>Saldo atual</th><th>Estoque mínimo</th><th>Controle</th><th>Situação</th></tr></thead><tbody>
        {loading ? <tr><td colSpan={5}>Carregando estoque…</td></tr> : visible.map(row => { const balance = Number(row.stock ?? 0), minimum = Number(row.min_stock ?? 0); const low = balance <= minimum; return <tr key={row.id ?? row.sku}><td><strong>{catalogProductTitle(row.name ?? '', row.sku)}</strong><small>{catalogProductSubtitle(row.sku)}</small></td><td><strong>{moneyQty(balance)}</strong></td><td>{moneyQty(minimum)}</td><td><span className={`status-pill ${row.stock_control ? 'is-active' : 'is-inactive'}`}>{row.stock_control ? 'Controlado' : 'Conferência manual'}</span></td><td><span className={`status-pill ${balance <= 0 ? 'danger' : low ? 'warning' : 'success'}`}>{balance <= 0 ? 'Sem estoque' : low ? 'Estoque baixo' : 'Disponível'}</span></td></tr> })}
        {!loading && visible.length === 0 && <tr><td colSpan={5} className="table-empty">Nenhum produto encontrado.</td></tr>}
      </tbody></table></div>
    </section>
    <div className="dashboard-grid" style={{ marginTop: 16 }}>
      <section className="panel"><div className="panel-heading"><div><h2>Registrar movimentação</h2><p>Entradas, saídas e contagem física.</p></div></div>
        {!canEdit ? <div className="form-warning">Seu perfil pode consultar o estoque, mas não registrar movimentações.</div> : <form onSubmit={register} className="editor-form" style={{ marginTop: 15 }}>
          <div className="form-grid"><label>Tipo de movimentação<select value={kind} onChange={e => setKind(e.target.value as typeof kind)}><option value="entrada">Entrada de mercadoria</option><option value="saida">Saída / perda / avaria</option><option value="ajuste">Ajuste de inventário</option></select></label>
          <label>Produto<select value={productId} onChange={e => setProductId(e.target.value)} required><option value="">Selecione um produto</option>{products.map(p => <option key={p.id} value={p.id}>{catalogProductTitle(p.name, p.sku)}{p.sku ? ` · ${p.sku}` : ''}{!p.active ? ' · Inativo' : ''}</option>)}</select></label>
          <label>{kind === 'ajuste' ? 'Quantidade física contada' : 'Quantidade'}<input type="number" min={kind === 'ajuste' ? 0 : 1} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} required /></label>
          <label>Observação (opcional)<input value={note} onChange={e => setNote(e.target.value)} placeholder="Ex.: compra, perda, avaria…" maxLength={240}/></label></div>
          {kind === 'ajuste' && productId && <p className="form-hint">Saldo atual: {moneyQty(Number(balances.find(b => b.id === productId)?.stock ?? 0))}. Informe a quantidade física final.</p>}
          <button className="primary-button action-button" disabled={saving || !productId}>{saving ? 'Salvando…' : kind === 'entrada' ? <><ArrowDownToLine size={16}/> Registrar entrada</> : kind === 'saida' ? <><ArrowUpFromLine size={16}/> Registrar saída</> : 'Salvar ajuste'}</button>
        </form>}
      </section>
      <section className="panel"><div className="panel-heading"><div><h2>Últimas movimentações</h2><p>As 30 movimentações mais recentes.</p></div></div>
        <div className="table-wrap" style={{ marginTop: 12 }}><table className="data-table"><thead><tr><th>Data</th><th>Produto</th><th>Tipo</th><th>Qtd.</th></tr></thead><tbody>{movements.map(m => <tr key={m.id}><td>{dateTime(m.created_at)}</td><td><strong>{productNames[m.product_id] ?? products.find(p => p.id === m.product_id)?.name ?? 'Produto'}</strong><small>{m.note ?? '—'}</small></td><td>{m.movement_type}</td><td>{moneyQty(m.quantity)}</td></tr>)}{!movements.length && <tr><td colSpan={4}>Nenhuma movimentação registrada.</td></tr>}</tbody></table></div>
      </section>
    </div>
  </>
}
