import { ArrowDownRight, ArrowUpRight, DollarSign, ShoppingBag, Package, TrendingUp } from 'lucide-react'
const cards = [
  { title: 'Vendas hoje', value: '—', note: 'Aguardando conexão com os dados', icon: DollarSign, trend: 'neutral' },
  { title: 'Pedidos', value: '—', note: 'Sem dados carregados', icon: ShoppingBag, trend: 'neutral' },
  { title: 'Produtos ativos', value: '—', note: 'Cadastro ainda não conectado', icon: Package, trend: 'neutral' },
  { title: 'Resultado do período', value: '—', note: 'Será calculado após configurar', icon: TrendingUp, trend: 'neutral' }
]
export default function DashboardPage() {
  return <div className="dashboard">
    <div className="page-heading"><div><span className="eyebrow">RESUMO DA OPERAÇÃO</span><h1>Visão geral</h1><p>Acompanhe os principais indicadores da adega.</p></div><span className="date-chip">{new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date())}</span></div>
    <div className="metric-grid">{cards.map(({ title, value, note, icon: Icon }) => <article className="metric-card" key={title}><div className="metric-top"><span>{title}</span><div className="metric-icon"><Icon size={19}/></div></div><strong className="metric-value">{value}</strong><small>{note}</small></article>)}</div>
    <div className="dashboard-grid"><article className="panel chart-panel"><div className="panel-heading"><div><h2>Movimentação de vendas</h2><p>Visualização será alimentada pelo banco de dados.</p></div><span className="muted-chip">Últimos 7 dias</span></div><div className="chart-placeholder"><div className="chart-bars">{[34,58,43,76,51,88,64].map((h,i)=><div key={i} style={{height:`${h}%`}}/>)}</div><div className="chart-labels"><span>Seg</span><span>Ter</span><span>Qua</span><span>Qui</span><span>Sex</span><span>Sáb</span><span>Dom</span></div></div></article>
    <article className="panel"><div className="panel-heading"><div><h2>Atividade recente</h2><p>Eventos do sistema</p></div></div><div className="empty-state"><div className="empty-icon"><ArrowUpRight size={20}/></div><strong>Nenhuma atividade ainda</strong><span>Quando as operações forem registradas, aparecerão aqui.</span></div></article></div>
    <div className="notice"><ArrowDownRight size={18}/><span><strong>Base inicial:</strong> indicadores demonstrativos de interface. Nenhuma venda, produto ou preço foi cadastrado ou inventado.</span></div>
  </div>
}
