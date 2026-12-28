import { useOnlineStatus } from '../../hooks/useOnlineStatus'
export default function PdvPage() {
  const online = useOnlineStatus()
  return <>
    <div className="page-heading"><div><span className="eyebrow">OPERAÇÃO DE LOJA</span><h1>Frente de caixa</h1><p>Registro de vendas e movimentação do caixa.</p></div></div>
    <section className="panel module-placeholder"><h2>{online ? 'PDV preparado para implementação' : 'Vendas bloqueadas offline'}</h2><p>{online ? 'A tela de venda será conectada ao catálogo, estoque e sessão de caixa após a configuração do Supabase.' : 'Não é possível concluir vendas sem conexão. Esta versão não mantém fila offline de vendas.'}</p><button disabled={!online} className="primary-button">Iniciar venda (indisponível nesta base)</button></section>
  </>
}
