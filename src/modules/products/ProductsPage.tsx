import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Plus, Pencil, Power, RefreshCw, Package } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { catalogProductTitle, catalogProductSubtitle } from './catalogDetails'

type Category = { id: string; name: string }
type Product = {
  id: string; sku: string | null; name: string; category_id: string | null
  sale_price: number; cost_price: number; min_stock: number; active: boolean; stock_control: boolean; created_at: string
}
type ProductStock = { id: string | null; stock: number | null; low_stock: boolean | null }

const money = (value: number) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const emptyForm = { sku: '', name: '', category_id: '', sale_price: '', cost_price: '0', min_stock: '0', stock_control: false }

export default function ProductsPage() {
  const { role } = useAuth()
  const canEdit = role === 'admin' || role === 'estoque'
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [stock, setStock] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('ativos')
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const [p, c, s] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('categories').select('*').order('name'),
      supabase.from('product_stock').select('id, stock, low_stock')
    ])
    if (p.error || c.error || s.error) setError(p.error?.message || c.error?.message || s.error?.message || 'Não foi possível carregar os dados.')
    else {
      setProducts((p.data ?? []) as Product[])
      setCategories((c.data ?? []) as Category[])
      const next: Record<string, number> = {}
      ;((s.data ?? []) as ProductStock[]).forEach(row => { if (row.id) next[row.id] = Number(row.stock ?? 0) })
      setStock(next)
    }
    setLoading(false)
  }, [])

  useEffect(() => { void load() }, [load])

  const visible = useMemo(() => products.filter(p => {
    const term = search.trim().toLocaleLowerCase('pt-BR')
    const matches = !term || p.name.toLocaleLowerCase('pt-BR').includes(term) || (p.sku ?? '').toLocaleLowerCase('pt-BR').includes(term)
    return matches && (!categoryFilter || p.category_id === categoryFilter) &&
      (statusFilter === 'todos' || (statusFilter === 'ativos' ? p.active : !p.active))
  }), [products, search, categoryFilter, statusFilter])

  function startNew() { setEditing(null); setForm(emptyForm); setShowForm(true); setError(''); setNotice('') }
  function startEdit(p: Product) {
    setEditing(p.id)
    setForm({ sku: p.sku ?? '', name: p.name, category_id: p.category_id ?? '', sale_price: String(p.sale_price), cost_price: String(p.cost_price), min_stock: String(p.min_stock), stock_control: p.stock_control ?? false })
    setShowForm(true); setError(''); setNotice('')
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || !canEdit) return
    const sale = Number(form.sale_price.replace(',', '.'))
    const cost = Number(form.cost_price.replace(',', '.'))
    const minimum = Number(form.min_stock.replace(',', '.'))
    if (!form.name.trim() || !Number.isFinite(sale) || sale < 0 || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(minimum) || minimum < 0) {
      setError('Confira nome, preços e estoque mínimo. Os preços não podem ser negativos e o estoque mínimo deve ser inteiro.'); return
    }
    setSaving(true); setError(''); setNotice('')
    const payload = { sku: form.sku.trim() || null, name: form.name.trim(), category_id: form.category_id || null, sale_price: sale, cost_price: cost, min_stock: minimum, stock_control: form.stock_control }
    const result = editing
      ? await supabase.from('products').update(payload).eq('id', editing)
      : await supabase.from('products').insert({ ...payload, active: true })
    setSaving(false)
    if (result.error) { setError(result.error.message.includes('duplicate') ? 'Já existe um produto com esse código.' : result.error.message); return }
    setShowForm(false); setNotice(editing ? 'Produto atualizado.' : 'Produto cadastrado.'); await load()
  }
  async function toggleActive(p: Product) {
    if (!supabase || !canEdit) return
    const result = await supabase.from('products').update({ active: !p.active }).eq('id', p.id)
    if (result.error) setError(result.error.message)
    else { setNotice(p.active ? 'Produto desativado.' : 'Produto reativado.'); await load() }
  }

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">CADASTRO</span><h1>Produtos</h1><p>Gerencie o catálogo, preços e estoque mínimo da loja.</p></div>
      {canEdit && <button className="primary-button action-button" onClick={startNew}><Plus size={17}/> Novo produto</button>}
    </div>
    {error && <div className="form-error page-alert">{error}</div>}
    {notice && <div className="success-message page-alert">{notice}</div>}
    <section className="panel">
      <div className="toolbar">
        <label className="search-field"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome ou código"/></label>
        <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">Todas as categorias</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select>
        <button className="secondary-button" onClick={()=>void load()} title="Atualizar"><RefreshCw size={16}/></button>
      </div>
      {showForm && <form className="editor-form" onSubmit={save}>
        <div className="panel-heading"><div><h2>{editing ? 'Editar produto' : 'Novo produto'}</h2><p>Os dados serão salvos no cadastro central da Gestão.</p></div><button type="button" className="text-button" onClick={()=>setShowForm(false)}>Fechar</button></div>
        <div className="form-grid">
          <label>Nome do produto *<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required maxLength={150}/></label>
          <label>Código / SKU<input value={form.sku} onChange={e=>setForm({...form,sku:e.target.value})} maxLength={80}/></label>
          <label>Categoria<select value={form.category_id} onChange={e=>setForm({...form,category_id:e.target.value})}><option value="">Sem categoria</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
          <label>Preço de custo (R$) *<input inputMode="decimal" value={form.cost_price} onChange={e=>setForm({...form,cost_price:e.target.value})} required/></label>
          <label>Preço de venda (R$) *<input inputMode="decimal" value={form.sale_price} onChange={e=>setForm({...form,sale_price:e.target.value})} required/></label>
          <label>Estoque mínimo (unidades) *<input type="number" min="0" step="1" value={form.min_stock} onChange={e=>setForm({...form,min_stock:e.target.value})} required/></label>
          <div><label><input type="checkbox" checked={form.stock_control} onChange={e=>setForm({...form,stock_control:e.target.checked})}/> Controlar saldo físico e bloquear venda sem estoque</label><small className="form-hint">Ative somente depois de registrar a contagem física inicial na tela Estoque.</small></div>
        </div>
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving}>{saving ? 'Salvando…' : 'Salvar produto'}</button></div>
      </form>}
      {loading ? <div className="table-empty">Carregando produtos…</div> : visible.length === 0 ? <div className="table-empty"><Package size={26}/><strong>Nenhum produto encontrado</strong><span>Altere os filtros ou cadastre um produto.</span></div> :
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Produto</th><th>Categoria</th><th>Preço custo</th><th>Preço venda</th><th>Estoque</th><th>Controle</th><th>Status</th>{canEdit && <th>Ações</th>}</tr></thead><tbody>
        {visible.map(p=><tr key={p.id}><td><strong>{catalogProductTitle(p.name, p.sku)}</strong><small>{catalogProductSubtitle(p.sku) || p.sku || 'Sem código'}</small></td><td>{categories.find(c=>c.id===p.category_id)?.name || '—'}</td><td>{money(p.cost_price)}</td><td>{money(p.sale_price)}</td><td><span className={(stock[p.id] ?? 0) <= p.min_stock ? 'stock-low' : ''}>{stock[p.id] ?? 0}</span><small>Mínimo: {p.min_stock}</small></td><td><span className={`status-pill ${p.stock_control ? 'is-active' : 'is-inactive'}`}>{p.stock_control ? 'Controlado' : 'Conferência manual'}</span></td><td><span className={`status-pill ${p.active ? 'is-active' : 'is-inactive'}`}>{p.active ? 'Ativo' : 'Inativo'}</span></td>{canEdit && <td><div className="table-actions"><button className="icon-button" onClick={()=>startEdit(p)} title="Editar"><Pencil size={16}/></button><button className="icon-button" onClick={()=>void toggleActive(p)} title={p.active ? 'Desativar' : 'Reativar'}><Power size={16}/></button></div></td>}</tr>)}
      </tbody></table></div>}
    </section>
  </>
}
