import { ArrowUpRight, DollarSign, ShoppingBag, Package, TrendingUp, Clock3, Sparkles } from 'lucide-react'
const cards = [
 { title:'Vendas hoje', value:'—', note:'Aguardando conexão com os dados', icon:DollarSign, accent:'gold', tag:'Vendas' },
 { title:'Pedidos', value:'—', note:'Sem dados carregados', icon:ShoppingBag, accent:'blue', tag:'Operação' },
 { title:'Produtos ativos', value:'—', note:'Cadastro ainda não conectado', icon:Package, accent:'green', tag:'Catálogo' },
 { title:'Resultado do período', value:'—', note:'Será calculado após configurar', icon:TrendingUp, accent:'violet', tag:'Financeiro' }
]
export default function DashboardPage() {
 return <div className="dashboard">
  <div className="page-heading"><div><span className="eyebrow">RESUMO DA OPERAÇÃO</span><h1>Visão geral</h1><p>Acompanhe os principais indicadores da adega.</p></div><span className="date-chip"><Clock3 size={14}/>{new Intl.DateTimeFormat('pt-BR',{dateStyle:'long'}).format(new Date())}</span></div>
  <div className="dashboard-welcome"><div className="welcome-mark"><Sparkles size={20}/></div><div><strong>Bem-vindo ao painel da Adega Santa Inês</strong><span>Seu resumo operacional em um só lugar. Os indicadores serão exibidos quando estiverem conectados aos dados reais.</span></div></div>
  <div className="metric-grid">{cards.map(({title,value,note,icon:Icon,accent,tag})=><article className={`metric-card metric-${accent}`} key={title}><div className="metric-card-head"><div className="metric-icon"><Icon size={20}/></div><span className="metric-tag">{tag}</span></div><span className="metric-label">{title}</span><strong className="metric-value">{value}</strong><div className="metric-foot"><span className="metric-dot"/><small>{note}</small></div></article>)}</div>
  <div className="dashboard-grid"><article className="panel chart-panel"><div className="panel-heading"><div><h2>Movimentação de vendas</h2><p>O histórico aparecerá após conectar os dados de vendas.</p></div><span className="muted-chip">Últimos 7 dias</span></div><div className="dashboard-empty-chart"><div className="dashboard-chart-icon"><TrendingUp size={23}/></div><strong>Seu gráfico de vendas ficará aqui</strong><span>Assim que houver dados disponíveis, você poderá acompanhar a evolução diária.</span></div></article>
  <article className="panel activity-panel"><div className="panel-heading"><div><h2>Atividade recente</h2><p>Eventos do sistema</p></div><span className="activity-live"><span/> Atualizações</span></div><div className="empty-state"><div className="empty-icon"><ArrowUpRight size={20}/></div><strong>Nenhuma atividade ainda</strong><span>Vendas, compras e movimentações registradas aparecerão aqui.</span></div></article></div>
  <div className="notice"><ArrowUpRight size={18}/><span><strong>Dados confiáveis:</strong> os indicadores não exibem valores fictícios. As informações serão apresentadas quando estiverem disponíveis no banco de dados.</span></div>
 </div>
}