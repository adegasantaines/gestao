import { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Plus, Pencil, Power, RefreshCw, Package, Bike, ImagePlus, X, Sparkles, UploadCloud } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'
import { catalogProductTitle, catalogProductSubtitle } from './catalogDetails'

type Category = { id: string; name: string }
type Product = {
  id: string; sku: string | null; name: string; category_id: string | null
  sale_price: number; cost_price: number; min_stock: number; active: boolean
  stock_control: boolean; delivery_enabled: boolean; image_url: string | null; created_at: string
}
type ProductStock = { id: string | null; stock: number | null; low_stock: boolean | null }

const money = (value: number) => Number(value || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const emptyForm = { sku: '', name: '', category_id: '', sale_price: '', cost_price: '0', min_stock: '0', stock_control: false, delivery_enabled: true, image_url: '' }
const categoryPrefix = (name: string) => {
  const value = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  if (value.includes('cerveja')) return 'CER'
  if (value.includes('whisky') || value.includes('whisk')) return 'WHI'
  if (value.includes('gin')) return 'GIN'
  if (value.includes('vinho')) return 'VIN'
  if (value.includes('cachaca')) return 'CAC'
  if (value.includes('energet')) return 'ENE'
  if (value.includes('refriger')) return 'REF'
  if (value.includes('cigar') || value.includes('tabac')) return 'TAB'
  if (value.includes('carvao') || value.includes('acessor')) return 'ACE'
  if (value.includes('salgad')) return 'SAL'
  if (value.includes('licor') || value.includes('aperitiv')) return 'LIC'
  if (value.includes('fardo')) return 'FAR'
  if (value.includes('combo')) return 'COM'
  if (value.includes('ice') || value.includes('chopp')) return 'ICE'
  return (name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'PRO')
}

export default function ProductsPage() {
  const { role } = useAuth()
  const canEdit = role === 'admin' || role === 'estoque'
  const isAdmin = role === 'admin'
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Category[]>([])
  const [stock, setStock] = useState<Record<string, number>>({})
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('ativos')
  const [editing, setEditing] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [showForm, setShowForm] = useState(false)
  const [deliveryEnabled, setDeliveryEnabled] = useState(true)
  const [deliverySaving, setDeliverySaving] = useState(false)
  const [skuTouched, setSkuTouched] = useState(false)

  const load = useCallback(async () => {
    if (!supabase) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const [p, c, s, settings] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('categories').select('*').order('name'),
      supabase.from('product_stock').select('id, stock, low_stock'),
      supabase.from('store_settings').select('delivery_enabled').eq('id', 1).maybeSingle()
    ])
    if (p.error || c.error || s.error || settings.error) setError(p.error?.message || c.error?.message || s.error?.message || settings.error?.message || 'Não foi possível carregar os dados.')
    else {
      setProducts((p.data ?? []) as Product[])
      setCategories((c.data ?? []) as Category[])
      setDeliveryEnabled(settings.data?.delivery_enabled ?? true)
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

  function suggestedSku(categoryId: string) {
    const category = categories.find(c => c.id === categoryId)
    const prefix = category ? categoryPrefix(category.name) : 'PRO'
    const used = new Set(products.map(p => (p.sku || '').toUpperCase()))
    let number = 1
    while (used.has(`${prefix}-${String(number).padStart(4, '0')}`)) number++
    return `${prefix}-${String(number).padStart(4, '0')}`
  }
  function startNew() {
    setEditing(null); setForm({ ...emptyForm, sku: suggestedSku('') }); setSkuTouched(false)
    setShowForm(true); setError(''); setNotice('')
  }
  function startEdit(p: Product) {
    setEditing(p.id); setSkuTouched(true)
    setForm({ sku: p.sku ?? '', name: p.name, category_id: p.category_id ?? '', sale_price: String(p.sale_price), cost_price: String(p.cost_price), min_stock: String(p.min_stock), stock_control: p.stock_control ?? false, delivery_enabled: p.delivery_enabled ?? true, image_url: p.image_url ?? '' })
    setShowForm(true); setError(''); setNotice('')
  }
  async function uploadImage(file?: File) {
    if (!supabase || !file || !canEdit) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setError('Use uma imagem JPG, PNG ou WEBP.'); return }
    if (file.size > 5 * 1024 * 1024) { setError('A imagem deve ter no máximo 5 MB.'); return }
    setUploading(true); setError('')
    const extension = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
    const path = `${crypto.randomUUID()}.${extension}`
    const { error: uploadError } = await supabase.storage.from('product-images').upload(path, file, { contentType: file.type, upsert: false })
    if (uploadError) setError('Não foi possível enviar a foto: ' + uploadError.message)
    else {
      const { data } = supabase.storage.from('product-images').getPublicUrl(path)
      setForm(current => ({ ...current, image_url: data.publicUrl }))
      setNotice('Foto enviada. Salve o produto para publicar a alteração.')
    }
    setUploading(false)
  }
  async function toggleDelivery() {
    if (!supabase || !isAdmin || deliverySaving) return
    const next = !deliveryEnabled
    if (!window.confirm(next ? 'Ligar o Delivery e voltar a receber pedidos pelo site?' : 'Desligar o Delivery? O catálogo ficará indisponível e novos pedidos não poderão ser enviados.')) return
    setDeliverySaving(true); setError(''); setNotice('')
    const { error: updateError } = await supabase.from('store_settings').upsert({ id: 1, delivery_enabled: next }, { onConflict: 'id' })
    setDeliverySaving(false)
    if (updateError) setError(updateError.message)
    else { setDeliveryEnabled(next); setNotice(next ? 'Delivery ligado.' : 'Delivery desligado.'); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault()
    if (!supabase || !canEdit) return
    const sale = Number(form.sale_price.replace(',', '.'))
    const cost = Number(form.cost_price.replace(',', '.'))
    const minimum = Number(form.min_stock.replace(',', '.'))
    if (!form.name.trim() || !form.sku.trim() || !Number.isFinite(sale) || sale <= 0 || !Number.isFinite(cost) || cost < 0 || !Number.isInteger(minimum) || minimum < 0) {
      setError('Confira nome, SKU, preços e estoque mínimo. O preço de venda deve ser maior que zero.'); return
    }
    setSaving(true); setError(''); setNotice('')
    const payload = { sku: form.sku.trim().toUpperCase(), name: form.name.trim(), category_id: form.category_id || null, sale_price: sale, cost_price: cost, min_stock: minimum, stock_control: form.stock_control, delivery_enabled: form.delivery_enabled, image_url: form.image_url || null }
    const result = editing
      ? await supabase.from('products').update(payload).eq('id', editing)
      : await supabase.from('products').insert({ ...payload, active: true })
    setSaving(false)
    if (result.error) { setError(result.error.message.toLowerCase().includes('duplicate') ? 'Já existe um produto com esse SKU. Gere outro código.' : result.error.message); return }
    setShowForm(false); setNotice(editing ? 'Produto atualizado.' : 'Produto cadastrado e incluído no catálogo do Delivery.'); await load()
  }
  async function toggleActive(p: Product) {
    if (!supabase || !canEdit) return
    const result = await supabase.from('products').update({ active: !p.active }).eq('id', p.id)
    if (result.error) setError(result.error.message)
    else { setNotice(p.active ? 'Produto desativado.' : 'Produto reativado.'); await load() }
  }

  return <>
    <div className="page-heading">
      <div><span className="eyebrow">CADASTRO E CATÁLOGO ONLINE</span><h1>Produtos</h1><p>Cadastre produtos uma única vez e controle se aparecem no Delivery.</p></div>
      <div className="product-heading-actions">
        {isAdmin && <button className={`delivery-master-toggle ${deliveryEnabled ? 'is-on' : 'is-off'}`} onClick={() => void toggleDelivery()} disabled={deliverySaving}>
          {deliveryEnabled ? <Bike size={17}/> : <Bike size={17}/>} {deliverySaving ? 'Atualizando…' : deliveryEnabled ? 'Delivery ligado' : 'Delivery desligado'}
        </button>}
        {canEdit && <button className="primary-button action-button" onClick={startNew}><Plus size={17}/> Novo produto</button>}
      </div>
    </div>
    {error && <div className="form-error page-alert">{error}</div>}
    {notice && <div className="success-message page-alert">{notice}</div>}
    <section className="panel">
      <div className="toolbar">
        <label className="search-field"><Search size={17}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Buscar por nome ou SKU"/></label>
        <select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">Todas as categorias</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select>
        <button className="secondary-button" onClick={()=>void load()} title="Atualizar"><RefreshCw size={16}/></button>
      </div>
      {showForm && <form className="editor-form product-editor" onSubmit={save}>
        <div className="panel-heading"><div><span className="eyebrow">{editing ? 'ATUALIZAÇÃO DE CADASTRO' : 'NOVO CADASTRO'}</span><h2>{editing ? 'Editar produto' : 'Adicionar produto'}</h2><p>O cadastro será compartilhado com o caixa, estoque e Delivery.</p></div><button type="button" className="text-button" onClick={()=>setShowForm(false)}>Fechar</button></div>
        <div className="product-editor-layout">
          <div className="product-photo-box">
            {form.image_url ? <img src={form.image_url} alt="Prévia do produto"/> : <div className="photo-placeholder"><ImagePlus size={30}/><strong>Foto do produto</strong><span>JPG, PNG ou WEBP até 5 MB</span></div>}
            <label className="secondary-button photo-upload-button"><UploadCloud size={16}/>{uploading ? 'Enviando…' : form.image_url ? 'Trocar foto' : 'Adicionar foto'}<input type="file" accept="image/jpeg,image/png,image/webp" disabled={uploading} onChange={e=>{void uploadImage(e.target.files?.[0]);e.currentTarget.value=''}} hidden/></label>
            {form.image_url && <button type="button" className="text-button remove-photo" onClick={()=>setForm({...form,image_url:''})}><X size={14}/> Remover foto</button>}
          </div>
          <div className="product-fields">
            <div className="form-grid">
              <label className="field-wide">Nome do produto *<input value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required maxLength={150} placeholder="Ex.: Cerveja Heineken  long neck"/></label>
              <label>Categoria<select value={form.category_id} onChange={e=>{const category_id=e.target.value;setForm(current=>({...current,category_id,...(!skuTouched?{sku:suggestedSku(category_id)}:{})}))}}><option value="">Selecione a categoria</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label>SKU sugerido *<div className="sku-input-wrap"><input value={form.sku} onChange={e=>{setSkuTouched(true);setForm({...form,sku:e.target.value.toUpperCase()})}} required maxLength={80}/><button type="button" title="Gerar outro SKU" onClick={()=>{setSkuTouched(false);setForm({...form,sku:suggestedSku(form.category_id)})}}><Sparkles size={15}/></button></div><small className="form-hint">Código por categoria; você pode editar.</small></label>
              <label>Preço de custo (R$) *<input inputMode="decimal" value={form.cost_price} onChange={e=>setForm({...form,cost_price:e.target.value})} required/></label>
              <label>Preço de venda (R$) *<input inputMode="decimal" value={form.sale_price} onChange={e=>setForm({...form,sale_price:e.target.value})} required/></label>
              <label>Estoque mínimo *<input type="number" min="0" step="1" value={form.min_stock} onChange={e=>setForm({...form,min_stock:e.target.value})} required/></label>
            </div>
            <div className="product-options">
              <label className="check-option"><input type="checkbox" checked={form.delivery_enabled} onChange={e=>setForm({...form,delivery_enabled:e.target.checked})}/><span><strong>Disponível no Delivery</strong><small>O produto entra automaticamente no catálogo online ao salvar.</small></span></label>
              <label className="check-option"><input type="checkbox" checked={form.stock_control} onChange={e=>setForm({...form,stock_control:e.target.checked})}/><span><strong>Controlar estoque físico</strong><small>Bloqueia pedidos quando não houver saldo. Ative após registrar a contagem inicial.</small></span></label>
            </div>
          </div>
        </div>
        <div className="form-actions"><button type="button" className="secondary-button" onClick={()=>setShowForm(false)}>Cancelar</button><button className="primary-button" disabled={saving || uploading}>{saving ? 'Salvando…' : uploading ? 'Aguarde o envio da foto…' : 'Salvar produto'}</button></div>
      </form>}
      {loading ? <div className="table-empty">Carregando produtos…</div> : visible.length === 0 ? <div className="table-empty"><Package size={26}/><strong>Nenhum produto encontrado</strong><span>Altere os filtros ou cadastre um produto.</span></div> :
      <div className="table-wrap"><table className="data-table"><thead><tr><th>Produto</th><th>Categoria</th><th>Preço custo</th><th>Preço venda</th><th>Estoque</th><th>Delivery</th><th>Status</th>{canEdit && <th>Ações</th>}</tr></thead><tbody>
        {visible.map(p=><tr key={p.id}><td><div className="product-table-cell">{p.image_url ? <img src={p.image_url} alt="" loading="lazy"/> : <span className="product-thumb-empty"><Package size={16}/></span>}<div><strong>{catalogProductTitle(p.name, p.sku)}</strong><small>{catalogProductSubtitle(p.sku) || p.sku || 'Sem SKU'}</small></div></div></td><td>{categories.find(c=>c.id===p.category_id)?.name || '—'}</td><td>{money(p.cost_price)}</td><td>{money(p.sale_price)}</td><td><span className={(stock[p.id] ?? 0) <= p.min_stock ? 'stock-low' : ''}>{stock[p.id] ?? 0}</span><small>Mínimo: {p.min_stock}</small></td><td><span className={`status-pill ${p.delivery_enabled ? 'is-active' : 'is-inactive'}`}>{p.delivery_enabled ? 'Publicado' : 'Oculto'}</span></td><td><span className={`status-pill ${p.active ? 'is-active' : 'is-inactive'}`}>{p.active ? 'Ativo' : 'Inativo'}</span></td>{canEdit && <td><div className="table-actions"><button className="icon-button" onClick={()=>startEdit(p)} title="Editar"><Pencil size={16}/></button><button className="icon-button" onClick={()=>void toggleActive(p)} title={p.active ? 'Desativar' : 'Reativar'}><Power size={16}/></button></div></td>}</tr>)}
      </tbody></table></div>}
    </section>
  </>
}
