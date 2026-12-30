import { useCallback, useEffect, useMemo, useState } from 'react'
import { Plus, RefreshCw, Wallet, TrendingUp, TrendingDown, ReceiptText } from 'lucide-react'
import { useAuth } from '../../auth/AuthProvider'
import { supabase } from '../../lib/supabase'

type Sale = { id: string; number: number; total: number; delivery_fee: number; service_fee: number; payment_method: string; created_at: string; status: string }
type Purchase = { id: string; supplier_name: string | null; total: number; purchased_at: string; status: string }
type Expense = { id: string; description: string; category: string; amount: number; due_date: string; paid_at: string | null; created_at: string }
const db = supabase as any
const money = (n: number) => Number(n || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const today = (() => { const d = new Date(); const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const day = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${day}` })()

export default function FinanceiroPage() {
  const { role } = useAuth()
  const allowed = role === 'admin' || role === 'financeiro'
  const [sales, setSales] = useState<Sale[]>([])
  const [purchases, setPurchases] = useState<Purchase[]>([])
  const [expenses, setExpenses] = useState<Expense[]>([])
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('Despesas gerais')
  const [amount, setAmount] = useState('')
  const [dueDate, setDueDate] = useState(today)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const fetchAll = async (table: string, columns: string, orderColumn: string, status?: string) => {
    const rows: any[] = []
    const pageSize = 500
    for (let from = 0; ; from += pageSize) {
      let query = db.from(table).select(columns).order(orderColumn, { ascending: false }).range(from, from + pageSize - 1)
      if (status) query = query.eq('status', status)
      const { data, error: queryError } = await query
      if (queryError) return { data: null, error: queryError }
      rows.push(...(data ?? []))
      if (!data || data.length < pageSize) break
    }
    return { data: rows, error: null }
  }
  const load = useCallback(async () => {
    if (!db) { setError('Supabase não está configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const [s, p, e] = await Promise.all([
      fetchAll('sales', 'id,number,total,delivery_fee,service_fee,payment_method,created_at,status', 'created_at', 'concluida'),
      fetchAll('purchases', 'id,supplier_name,total,purchased_at,status', 'purchased_at', 'confirmada'),
      fetchAll('finance_expenses', 'id,description,category,amount,due_date,paid_at,created_at', 'created_at')
    ])
    const failure = s.error || p.error || e.error
    if (failure) setError(failure.message)
    else { setSales(s.data ?? []); setPurchases(p.data ?? []); setExpenses(e.data ?? []) }
    setLoading(false)
  }, [])
  useEffect(() => { void load() }, [load])
  const grossReceipts = useMemo(() => sales.reduce((a, x) => a + Number(x.total || 0), 0), [sales])
  const serviceFees = useMemo(() => sales.reduce((a, x) => a + Number(x.service_fee || 0), 0), [sales])
  const deliveryFees = useMemo(() => sales.reduce((a, x) => a + Number(x.delivery_fee || 0), 0), [sales])
  const productRevenue = grossReceipts - serviceFees - deliveryFees
  const purchasesTotal = useMemo(() => purchases.reduce((a, x) => a + Number(x.total), 0), [purchases])
  const expensesTotal = useMemo(() => expenses.reduce((a, x) => a + Number(x.amount), 0), [expenses])
  const paidExpenses = useMemo(() => expenses.filter(x => x.paid_at).reduce((a, x) => a + Number(x.amount), 0), [expenses])
  const pendingExpenses = expensesTotal - paidExpenses
  const result = productRevenue - purchasesTotal - expensesTotal
  async function addExpense() {
    if (!allowed || !description.trim() || !(Number(amount) > 0)) return
    setBusy(true); setError(''); setNotice('')
    const { error: err } = await db.from('finance_expenses').insert({ description: description.trim(), category, amount: Number(amount), due_date: dueDate })
    setBusy(false)
    if (err) setError(err.message)
    else { setDescription(''); setAmount(''); setNotice('Despesa cadastrada.'); await load() }
  }
  async function markPaid(id: string) {
    if (!allowed || !window.confirm('Registrar o pagamento desta despesa?')) return
    setBusy(true); const { error: err } = await db.rpc('finance_mark_expense_paid', { p_expense_id: id }); setBusy(false)
    if (err) setError(err.message); else { setNotice('Pagamento registrado.'); await load() }
  }
  return <>
    <div className="page-heading"><div><span className="eyebrow">CONTROLE FINANCEIRO</span><h1>Financeiro</h1><p>Resumo de vendas, compras confirmadas e despesas cadastradas.</p></div><button className="secondary-button" onClick={() => void load()}><RefreshCw size={15}/> Atualizar</button></div>
    {error && <div className="form-error page-alert">{error}</div>}{notice && <div className="success-message page-alert">{notice}</div>}
    <div className="stats-grid">
      <section className="stat-card"><div><span>Receita de produtos</span><TrendingUp size={18}/></div><strong>{money(productRevenue)}</strong><small>Vendas menos entrega e reserva de serviço</small></section>
      <section className="stat-card"><div><span>Reserva de serviço</span><Wallet size={18}/></div><strong>{money(serviceFees)}</strong><small>Taxas de serviço dos pedidos concluídos</small></section>
      <section className="stat-card"><div><span>Taxas de entrega</span><Wallet size={18}/></div><strong>{money(deliveryFees)}</strong><small>Valor cobrado para entrega nos pedidos concluídos</small></section>
      <section className="stat-card"><div><span>Compras recebidas</span><ReceiptText size={18}/></div><strong>{money(purchasesTotal)}</strong><small>Compras confirmadas</small></section>
      <section className="stat-card"><div><span>Despesas cadastradas</span><TrendingDown size={18}/></div><strong>{money(expensesTotal)}</strong><small>Pagas e pendentes</small></section>
      <section className="stat-card"><div><span>Resultado simplificado</span><Wallet size={18}/></div><strong>{money(result)}</strong><small>Produtos menos compras recebidas e despesas</small></section>
    </div>
    <section className="panel" style={{ marginTop: 18 }}><div className="panel-heading"><div><h2>Despesas</h2><p>Cadastre despesas e registre quando forem pagas.</p></div></div>
      {!allowed && <div className="form-warning page-alert">Apenas admin ou financeiro pode cadastrar e pagar despesas.</div>}
      <div className="form-grid" style={{ marginTop: 16 }}>
        <label>Descrição<input value={description} onChange={e => setDescription(e.target.value)} placeholder="Ex.: conta de energia" /></label>
        <label>Categoria<select value={category} onChange={e => setCategory(e.target.value)}><option>Despesas gerais</option><option>Aluguel</option><option>Energia</option><option>Água</option><option>Internet</option><option>Funcionários</option><option>Impostos</option><option>Manutenção</option><option>Frete</option></select></label>
        <label>Valor (R$)<input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0,00" /></label>
        <label>Vencimento<input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} /></label>
      </div>
      <div className="form-actions"><button className="primary-button" disabled={!allowed || busy || !description.trim() || !(Number(amount) > 0)} onClick={() => void addExpense()}><Plus size={15}/> Cadastrar despesa</button></div>
      <div className="table-wrap" style={{ marginTop: 16 }}><table className="data-table"><thead><tr><th>Descrição</th><th>Categoria</th><th>Vencimento</th><th>Valor</th><th>Situação</th><th>Ação</th></tr></thead><tbody>{expenses.map(x => <tr key={x.id}><td>{x.description}</td><td>{x.category}</td><td>{new Date(`${x.due_date}T12:00:00`).toLocaleDateString('pt-BR')}</td><td>{money(Number(x.amount))}</td><td><span className={`status-pill ${x.paid_at ? 'success' : 'warning'}`}>{x.paid_at ? 'Pago' : 'Pendente'}</span></td><td>{!x.paid_at && allowed ? <button className="secondary-button" disabled={busy} onClick={() => void markPaid(x.id)}>Marcar pago</button> : '—'}</td></tr>)}</tbody></table>{!expenses.length && <div className="table-empty">Nenhuma despesa cadastrada.</div>}</div>
    </section>
    <section className="panel" style={{ marginTop: 18 }}><div className="panel-heading"><div><h2>Movimentações de origem</h2><p>Vendas, taxas, compras e despesas são consolidadas sem duplicar lançamentos.</p></div></div>
      <div className="form-grid"><div><strong>Despesas pagas</strong><h2>{money(paidExpenses)}</h2></div><div><strong>Despesas pendentes</strong><h2>{money(pendingExpenses)}</h2></div><div><strong>Vendas registradas</strong><h2>{sales.length}</h2></div><div><strong>Compras recebidas</strong><h2>{purchases.length}</h2></div></div>
      <p className="form-hint">Critério: percorre vendas, compras e despesas em páginas de 500 registros, sem limitar o total ao primeiro lote. Receita de produtos exclui a taxa de entrega e a reserva de serviço (R$ 0,99), exibidas separadamente. Compras confirmadas representam mercadoria recebida, não pagamento ao fornecedor. Este resultado é gerencial simplificado, não fluxo de caixa nem DRE contábil; contas a pagar de fornecedores e conciliação de recebimentos ainda não estão implementadas.</p>
    </section>
    {loading && <div className="table-empty">Carregando dados financeiros…</div>}
  </>
}
