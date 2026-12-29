import { useCallback, useEffect, useMemo, useState } from 'react'
import { Download, RefreshCw, TrendingUp, ShoppingCart, Package, Wallet, CalendarDays } from 'lucide-react'
import { supabase } from '../../lib/supabase'

const db = supabase as any
const money = (n: number) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const today = new Date()
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const firstMonth = new Date(today.getFullYear(), today.getMonth(), 1)
type Sale = { id: string; number: number; total: number; payment_method: string; created_at: string; status: string }
type Purchase = { id: string; supplier_name: string | null; invoice_number: string | null; total: number; purchased_at: string; status: string }
type Expense = { id: string; description: string; category: string; amount: number; due_date: string; paid_at: string | null; created_at: string }
type Item = { product_id: string; quantity: number; unit_price: number }
type Product = { id: string; name: string; sku: string | null; stock: number | null; min_stock: number | null; low_stock: boolean | null }
type Movement = { id: string; product_id: string; movement_type: string; quantity: number; created_at: string; note: string | null }

function downloadCsv(name: string, rows: (string | number)[][]) {
  const csv = rows.map(row => row.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n')
  const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url)
}

export default function RelatoriosPage() {
  const [start, setStart] = useState(iso(firstMonth))
  const [end, setEnd] = useState(iso(today))
  const [sales, setSales] = useState<Sale[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [saleItems, setSaleItems] = useState<Item[]>([])
  const [products, setProducts] = useState<Product[]>([])
  const [movements, setMovements] = useState<Movement[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!start || !end || start > end) { setError('Informe um período válido.'); return }
    setLoading(true); setError('')
    const from = `${start}T00:00:00`; const to = `${end}T23:59:59.999`
    const results = await Promise.all([
      db.from('sales').select('id,number,total,payment_method,created_at,status').gte('created_at', from).lte('created_at', to).order('created_at', { ascending: false }).limit(5000),
      db.from('purchases').select('id,supplier_name,invoice_number,total,purchased_at,status').gte('purchased_at', start).lte('purchased_at', end).eq('status', 'confirmada').order('purchased_at', { ascending: false }).limit(5000),
      db.from('finance_expenses').select('id,description,category,amount,due_date,paid_at,created_at').gte('created_at', from).lte('created_at', to).order('created_at', { ascending: false }).limit(5000),
      db.from('product_stock').select('id,sku,name,stock,min_stock,low_stock').eq('active', true).order('name').limit(5000),
      db.from('stock_movements').select('id,product_id,movement_type,quantity,created_at,note').gte('created_at', from).lte('created_at', to).order('created_at', { ascending: false }).limit(10000)
    ])
    const failure = results.find(r => r.error)?.error
    if (failure) { setError(failure.message); setLoading(false); return }
    const s = (results[0].data ?? []) as Sale[]
    setSales(s.filter(x => x.status === 'concluida'))
    setPurchases((results[1].data ?? []) as Purchase[])
    setExpenses((results[2].data ?? []) as Expense[])
    setProducts((results[3].data ?? []) as Product[])
    setMovements((results[4].data ?? []) as Movement[])
    if (s.length) {
      const ids = s.map(x => x.id)
      const { data, error: itemError } = await db.from('sale_items').select('product_id,quantity,unit_price').in('sale_id', ids).limit(20000)
      if (itemError) setError(`Vendas carregadas, mas os itens não puderam ser consultados: ${itemError.message}`)
      setSaleItems((data ?? []) as Item[])
    } else setSaleItems([])
    setLoading(false)
  }, [start, end])
  useEffect(() => { void load() }, [load])

  const revenue = useMemo(() => sales.reduce((a, x) => a + Number(x.total), 0), [sales])
  const purchasesTotal = useMemo(() => purchases.reduce((a, x) => a + Number(x.total), 0), [purchases])
  const paidExpenses = useMemo(() => expenses.filter(x => x.paid_at).reduce((a, x) => a + Number(x.amount), 0), [expenses])
  const paymentTotals = useMemo(() => sales.reduce<Record<string, number>>((a, x) => { a[x.payment_method] = (a[x.payment_method] || 0) + Number(x.total); return a }, {}), [sales])
  const productTotals = useMemo(() => {
    const sums = new Map<string, { quantity: number; total: number }>()
    saleItems.forEach(x => { const v = sums.get(x.product_id) || { quantity: 0, total: 0 }; v.quantity += Number(x.quantity); v.total += Number(x.quantity) * Number(x.unit_price); sums.set(x.product_id, v) })
    return [...sums.entries()].map(([id, v]) => ({ id, name: products.find(p => p.id === id)?.name || `Produto ${id.slice(0, 8)}`, ...v })).sort((a, b) => b.quantity - a.quantity).slice(0, 10)
  }, [saleItems, products])
  const lowStock = products.filter(p => p.low_stock || Number(p.stock || 0) <= Number(p.min_stock || 0))
  const entries = movements.filter(m => m.quantity > 0).reduce((a, m) => a + m.quantity, 0)
  const exits = movements.filter(m => m.quantity < 0).reduce((a, m) => a + Math.abs(m.quantity), 0)

  function exportSales() { downloadCsv(`relatorio-vendas-${start}-${end}.csv`, [['Venda', 'Data', 'Pagamento', 'Total'], ...sales.map(x => [x.number, new Date(x.created_at).toLocaleString('pt-BR'), x.payment_method, Number(x.total).toFixed(2)])]) }
  function exportProducts() { downloadCsv(`produtos-mais-vendidos-${start}-${end}.csv`, [['Produto', 'Quantidade', 'Faturamento'], ...productTotals.map(x => [x.name, x.quantity, x.total.toFixed(2)])]) }
  function exportMovements() { downloadCsv(`movimentacoes-${start}-${end}.csv`, [['Data', 'Produto ID', 'Tipo', 'Quantidade', 'Observação'], ...movements.map(x => [new Date(x.created_at).toLocaleString('pt-BR'), x.product_id, x.movement_type, x.quantity, x.note || ''])]) }

  return <>
    <div className="page-heading"><div><span className="eyebrow">ANÁLISE DA OPERAÇÃO</span><h1>Relatórios</h1><p>Indicadores de vendas, compras, estoque e despesas no período selecionado.</p></div><button className="secondary-button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> Atualizar</button></div>
    <section className="panel" style={{ marginBottom: 17 }}><div className="toolbar" style={{ marginBottom: 0 }}><CalendarDays size={18}/><label style={{ color: '#aab6c9', fontSize: 11 }}>De <input type="date" value={start} max={end} onChange={e => setStart(e.target.value)} /></label><label style={{ color: '#aab6c9', fontSize: 11 }}>Até <input type="date" value={end} min={start} onChange={e => setEnd(e.target.value)} /></label><button className="secondary-button" onClick={() => { setStart(iso(today)); setEnd(iso(today)) }}>Hoje</button><button className="secondary-button" onClick={() => { setStart(iso(firstMonth)); setEnd(iso(today)) }}>Este mês</button></div></section>
    {error && <div className="form-error page-alert">{error}</div>}
    <div className="metric-grid">
      <section className="metric-card"><div className="metric-top"><span>Faturamento em vendas</span><span className="metric-icon"><TrendingUp size={17}/></span></div><strong className="metric-value">{money(revenue)}</strong><small>{sales.length} vendas concluídas</small></section>
      <section className="metric-card"><div className="metric-top"><span>Compras recebidas</span><span className="metric-icon"><ShoppingCart size={17}/></span></div><strong className="metric-value">{money(purchasesTotal)}</strong><small>{purchases.length} compras confirmadas</small></section>
      <section className="metric-card"><div className="metric-top"><span>Despesas pagas</span><span className="metric-icon"><Wallet size={17}/></span></div><strong className="metric-value">{money(paidExpenses)}</strong><small>{expenses.filter(x => x.paid_at).length} despesas pagas no período de cadastro</small></section>
      <section className="metric-card"><div className="metric-top"><span>Produtos com estoque baixo</span><span className="metric-icon"><Package size={17}/></span></div><strong className="metric-value">{lowStock.length}</strong><small>Posição atual do estoque</small></section>
    </div>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Produtos mais vendidos</h2><p>Ordenados por quantidade no período.</p></div><button className="secondary-button" onClick={exportProducts}><Download size={14}/> CSV</button></div><div className="table-wrap" style={{ marginTop: 14 }}><table className="data-table"><thead><tr><th>Produto</th><th>Unidades</th><th>Faturamento</th></tr></thead><tbody>{productTotals.map(x => <tr key={x.id}><td>{x.name}</td><td>{x.quantity}</td><td>{money(x.total)}</td></tr>)}</tbody></table>{!productTotals.length && <div className="table-empty">Sem itens de venda no período.</div>}</div></section>
      <section className="panel"><div className="panel-heading"><div><h2>Vendas por pagamento</h2><p>Distribuição do faturamento.</p></div><button className="secondary-button" onClick={exportSales}><Download size={14}/> CSV</button></div><div className="table-wrap" style={{ marginTop: 14 }}><table className="data-table"><thead><tr><th>Forma</th><th>Faturamento</th></tr></thead><tbody>{Object.entries(paymentTotals).map(([k, v]) => <tr key={k}><td>{k.toUpperCase()}</td><td>{money(v)}</td></tr>)}</tbody></table>{!Object.keys(paymentTotals).length && <div className="table-empty">Sem vendas no período.</div>}</div></section>
    </div>
    <div className="dashboard-grid">
      <section className="panel"><div className="panel-heading"><div><h2>Movimentações de estoque</h2><p>Movimentos registrados no período.</p></div><button className="secondary-button" onClick={exportMovements}><Download size={14}/> CSV</button></div><div className="form-grid" style={{ marginTop: 18 }}><div><strong>Entradas</strong><h2>{entries} un.</h2></div><div><strong>Saídas</strong><h2>{exits} un.</h2></div><div><strong>Movimentos</strong><h2>{movements.length}</h2></div></div></section>
      <section className="panel"><div className="panel-heading"><div><h2>Estoque baixo</h2><p>Produtos que atingiram o estoque mínimo.</p></div></div><div className="table-wrap" style={{ marginTop: 14 }}><table className="data-table"><thead><tr><th>Produto</th><th>Estoque</th><th>Mínimo</th></tr></thead><tbody>{lowStock.slice(0, 12).map(p => <tr key={p.id}><td>{p.name}</td><td>{p.stock ?? 0}</td><td>{p.min_stock ?? 0}</td></tr>)}</tbody></table>{!lowStock.length && <div className="table-empty">Nenhum produto abaixo do mínimo.</div>}</div></section>
    </div>
    <section className="panel" style={{ marginTop: 17 }}><div className="panel-heading"><div><h2>Compras confirmadas</h2><p>Recebimentos de mercadoria no período; não representa necessariamente pagamento ao fornecedor.</p></div></div><div className="table-wrap" style={{ marginTop: 14 }}><table className="data-table"><thead><tr><th>Data</th><th>Fornecedor</th><th>Nota</th><th>Total</th></tr></thead><tbody>{purchases.map(p => <tr key={p.id}><td>{new Date(`${p.purchased_at}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{p.supplier_name || '—'}</td><td>{p.invoice_number || '—'}</td><td>{money(Number(p.total))}</td></tr>)}</tbody></table>{!purchases.length && <div className="table-empty">Nenhuma compra confirmada no período.</div>}</div></section>
    {loading && <div className="table-empty">Carregando relatórios…</div>}
    <p className="form-hint">Os relatórios consideram até 5.000 vendas/compras/despesas e 10.000 movimentações por consulta. Estoque baixo mostra a posição atual, independentemente do período. Exportações disponíveis nesta versão: CSV compatível com Excel.</p>
  </>
}
