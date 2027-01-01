import { useCallback, useEffect, useRef, useState } from 'react'
import { Bike } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../auth/AuthProvider'

type Order = {
  id: string; customer_name: string; customer_phone: string
  fulfillment_type: 'entrega' | 'retirada'; status: string
  payment_method: string; payment_status: string
  subtotal: number; delivery_fee: number; service_fee: number; total: number
  address_snapshot: { street?: string; number?: string; district?: string; city?: string; cep?: string; extra?: string } | null
  notes: string | null; sale_id: string | null; created_at: string
  items: Array<{ id: string; product_name_snapshot: string; quantity: number; unit_price: number; line_total: number }>
}
const money = (v: number) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dateTime = (v: string) => new Date(v).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })

const escapeHtml = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char] as string))
function printOrderTicket(order: Order, target: Window) {
  let printStarted = false
  const printOnce = () => {
    if (printStarted || target.closed) return
    printStarted = true
    target.focus()
    target.print()
  }
  target.onload = () => window.setTimeout(printOnce, 300)
  const address = order.address_snapshot
    ? [order.address_snapshot.street, order.address_snapshot.number, order.address_snapshot.district, order.address_snapshot.city, order.address_snapshot.cep, order.address_snapshot.extra].filter(Boolean).join(', ')
    : ''
  const rows = order.items.map(item => `<div class="item-detail"><div class="product-name">${escapeHtml(item.product_name_snapshot)}</div><div class="item"><span>${Number(item.quantity)} x ${money(Number(item.unit_price))}</span><b>${money(Number(item.line_total ?? item.quantity * item.unit_price))}</b></div></div>`).join('')
  target.document.open()
  target.document.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Pedido ${escapeHtml(order.id.slice(0,8))}</title><style>
    @page{size:58mm auto;margin:3mm}*{box-sizing:border-box}body{width:52mm;margin:0 auto;color:#000;font:11px/1.35 Arial,sans-serif}
    h1{font-size:15px;text-align:center;margin:3px 0}h2{font-size:12px;margin:8px 0 3px}.center{text-align:center}
    .muted{font-size:9px}.line{border-top:1px dashed #000;margin:8px 0}.item{display:flex;justify-content:space-between;gap:5px;margin:3px 0}.item span{max-width:36mm;overflow-wrap:anywhere}.item-detail{margin:7px 0}.product-name{font-weight:bold;overflow-wrap:anywhere}
    .total{font-size:15px;font-weight:bold}.label{font-weight:bold}.wrap{overflow-wrap:anywhere}
  </style></head><body>
    <h1>ADEGA SANTA INÊS</h1><div class="center"><b>COMANDA DO DELIVERY</b><div class="muted">Pedido #${escapeHtml(order.id.slice(0,8).toUpperCase())}</div></div>
    <div class="line"></div><div><b>Recebido:</b> ${escapeHtml(dateTime(order.created_at))}</div>
    <div><b>Cliente:</b> ${escapeHtml(order.customer_name)}</div><div><b>Telefone:</b> ${escapeHtml(order.customer_phone)}</div>
    <div><b>Modalidade:</b> ${order.fulfillment_type==='entrega'?'Entrega':'Retirada'}</div>
    ${address?`<div><b>Endereço:</b> <span class="wrap">${escapeHtml(address)}</span></div>`:''}
    <div class="line"></div><h2>ITENS DO PEDIDO</h2>${rows}
    <div class="line"></div><div class="item"><span>Subtotal</span><b>${money(Number(order.subtotal))}</b></div>
    <div class="item"><span>Entrega</span><b>${money(Number(order.delivery_fee))}</b></div>
    <div class="item"><span>Taxa de serviço</span><b>${money(Number(order.service_fee))}</b></div>
    <div class="item total"><span>TOTAL</span><b>${money(Number(order.total))}</b></div>
    <div class="line"></div><div><b>Pagamento:</b> ${escapeHtml(order.payment_method)} — ${escapeHtml(order.payment_status)}</div>
    ${order.notes?`<div><b>Observações:</b> <span class="wrap">${escapeHtml(order.notes)}</span></div>`:''}
    <div class="line"></div><div class="center muted">Conferir os itens antes de preparar.</div>
  </body></html>`)
  target.document.close()
  // Fallback caso o navegador não dispare o evento load da janela de impressão.
  window.setTimeout(printOnce, 1200)
}
const labels: Record<string,string> = { recebido:'Aguardando conferência',aceito:'Aceito',em_preparacao:'Em preparação',saiu_entrega:'Saiu para entrega',pronto_retirada:'Pronto para retirada',concluido:'Concluído',rejeitado:'Rejeitado',cancelado:'Cancelado' }

function playNewOrderSound(ctx: AudioContext) {
  if (ctx.state === 'suspended') void ctx.resume()
  const master = ctx.createGain()
  master.gain.setValueAtTime(0.88, ctx.currentTime)
  master.connect(ctx.destination)
  // Alerta curto, agudo e em duas chamadas para ser percebido no ambiente da loja.
  const notes = [
    { at: 0, freq: 784 }, { at: 0.20, freq: 1175 },
    { at: 0.48, freq: 932 }, { at: 0.68, freq: 1397 },
    { at: 1.02, freq: 784 }, { at: 1.22, freq: 1175 },
    { at: 1.50, freq: 932 }, { at: 1.70, freq: 1568 }
  ]
  notes.forEach(({ at, freq }, index) => {
    const start = ctx.currentTime + at
    const tone = ctx.createOscillator()
    const overtone = ctx.createOscillator()
    const gain = ctx.createGain()
    tone.type = 'triangle'
    tone.frequency.setValueAtTime(freq, start)
    overtone.type = 'square'
    overtone.frequency.setValueAtTime(freq * 1.5, start)
    gain.gain.setValueAtTime(0.0001, start)
    gain.gain.exponentialRampToValueAtTime(0.42, start + 0.018)
    gain.gain.setValueAtTime(0.42, start + 0.12)
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.23)
    tone.connect(gain)
    overtone.connect(gain)
    gain.connect(master)
    tone.start(start); overtone.start(start)
    tone.stop(start + 0.25); overtone.stop(start + 0.25)
    if (index === notes.length - 1) tone.onended = () => master.disconnect()
  })
}

export default function DeliveryPage() {
  const { role } = useAuth()
  const [orders,setOrders] = useState<Order[]>([])
  const [filter,setFilter] = useState('ativos')
  const [loading,setLoading] = useState(true)
  const [busy,setBusy] = useState<string|null>(null)
  const [error,setError] = useState('')
  const [notice,setNotice] = useState('')
  const [newOrderAlert,setNewOrderAlert] = useState(false)
  const [soundEnabled,setSoundEnabled] = useState(false)
  const audioContextRef = useRef<AudioContext | null>(null)
  const soundEnabledRef = useRef(false)
  const knownOrderIdsRef = useRef<Set<string> | null>(null)
  const pageOpenedAtRef = useRef(Date.now())
  const [deliveryEnabled,setDeliveryEnabled] = useState(true)
  const [deliverySaving,setDeliverySaving] = useState(false)
  const alertForNewOrder = useCallback(() => {
    setNewOrderAlert(true)
    if (soundEnabledRef.current) {
      try {
        const ctx = audioContextRef.current
        if (ctx) playNewOrderSound(ctx)
      } catch (audioError) {
        console.warn('[Delivery] Não foi possível reproduzir o alerta sonoro.', audioError)
      }
    }
    if ('Notification' in window && Notification.permission === 'granted') {
      try { new Notification('Novo pedido — Adega Santa Inês', { body: 'Um novo pedido chegou pelo Delivery.' }) } catch {}
    }
  }, [])
  const load = useCallback(async () => {
    const db = supabase as any
    if (!db) { setError('Supabase não configurado.'); setLoading(false); return }
    setLoading(true); setError('')
    const {data:settings,error:settingsErr} = await db.from('store_settings').select('delivery_enabled').eq('id',1).maybeSingle()
    if(settingsErr) setError('Falha ao carregar configuração do Delivery: '+settingsErr.message)
    else setDeliveryEnabled(settings?.delivery_enabled ?? true)
    const {data,error:err} = await db.from('delivery_orders')
      .select('*,delivery_order_items(id,product_name_snapshot,quantity,unit_price,line_total)')
      .order('created_at',{ascending:false}).limit(100)
    if (err) {
      setError('Falha ao carregar pedidos: '+err.message)
    } else {
      const nextOrders = (data||[]).map((o:any)=>({...o,items:o.delivery_order_items||[]}))
      const nextIds = new Set<string>(nextOrders.map((o:Order)=>o.id))
      if (knownOrderIdsRef.current === null) {
        // Inclui pedidos que chegaram durante o carregamento inicial da tela.
        const arrivedDuringStartup = nextOrders.filter((o:Order)=>o.status==='recebido' && Date.parse(o.created_at)>=pageOpenedAtRef.current)
        if (arrivedDuringStartup.length > 0) alertForNewOrder()
        knownOrderIdsRef.current = nextIds
      } else {
        const arrived = nextOrders.filter((o:Order)=>o.status==='recebido' && !knownOrderIdsRef.current?.has(o.id))
        if (arrived.length > 0) alertForNewOrder()
        knownOrderIdsRef.current = nextIds
      }
      setOrders(nextOrders)
    }
    setLoading(false)
  },[alertForNewOrder])
  useEffect(()=>{void load()},[load])
  // Contingência: mantém a lista atualizada mesmo se a conexão Realtime cair.
  useEffect(()=>{
    const timer=window.setInterval(()=>{void load()},15000)
    return ()=>window.clearInterval(timer)
  },[load])
  useEffect(()=>{
    const db=supabase as any
    if(!db)return
    const channel=db.channel('delivery-orders-live')
      .on('postgres_changes',{event:'INSERT',schema:'public',table:'delivery_orders'},()=>{
        // A lista é a fonte da verdade; o detector em load também cobre quedas do Realtime.
        void load()
      }).subscribe((status:string)=>{
        if(status==='CHANNEL_ERROR'||status==='TIMED_OUT'||status==='CLOSED') {
          console.warn('[Delivery] Realtime indisponível; a consulta periódica continuará ativa.')
        }
      })
    return ()=>{void db.removeChannel(channel)}
  },[load])
  function testPrinter() {
    const printWindow = window.open('', '_blank', 'width=420,height=640')
    if (!printWindow) { setError('O navegador bloqueou a janela de impressão. Permita pop-ups para este site e tente novamente.'); return }
    const now = new Date().toLocaleString('pt-BR')
    printWindow.document.open()
    printWindow.document.write([
      '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Teste de impressora</title>',
      '<style>@page{size:58mm auto;margin:3mm}*{box-sizing:border-box}body{width:52mm;margin:0 auto;color:#000;font:12px/1.35 Arial,sans-serif}.center{text-align:center}.line{border-top:1px dashed #000;margin:9px 0}h1{font-size:16px;margin:5px 0}h2{font-size:13px;margin:8px 0 3px}.big{font-size:18px;font-weight:700;letter-spacing:1px}.small{font-size:10px}</style></head><body>',
      '<div class="center"><h1>ADEGA SANTA INÊS</h1><p class="big">TESTE DE IMPRESSORA</p></div>',
      '<div class="line"></div><p><b>Impressora:</b> térmica 58 mm</p><p><b>Setor:</b> Delivery / Gestão</p><p><b>Data:</b> ', now, '</p>',
      '<div class="line"></div><div class="center"><h2>TESTE DE TEXTO</h2><p>ABCDEFGHIJKLMNOPQRSTUVWXYZ</p><p>0123456789</p><p>Á É Í Ó Ú Ã Õ Ç</p></div>',
      '<div class="line"></div><p>Se este comprovante foi impresso com texto legível e alinhado, a comunicação básica com a impressora está funcionando.</p>',
      '<div class="line"></div><p class="center"><b>FIM DO TESTE</b></p><p class="center small">Adega Santa Inês</p>',
      '<script>window.onload=function(){setTimeout(function(){window.focus();window.print()},250)};<\/script></body></html>'
    ].join(''))
    printWindow.document.close()
    setError('')
    setNotice('Teste preparado. Na janela de impressão, selecione POS58 Printer (2) / USB002 e confirme a impressão.')
  }
  async function toggleDelivery() {
    const db=supabase as any
    if(!db||role!=='admin'||deliverySaving)return
    const next=!deliveryEnabled
    if(!window.confirm(next?'Ligar o Delivery e voltar a receber pedidos pelo site?':'Desligar o Delivery? O catálogo ficará indisponível e novos pedidos não poderão ser enviados.'))return
    setDeliverySaving(true);setError('');setNotice('')
    const {error:err}=await db.from('store_settings').upsert({id:1,delivery_enabled:next},{onConflict:'id'})
    setDeliverySaving(false)
    if(err)setError('Não foi possível alterar o Delivery: '+err.message)
    else{setDeliveryEnabled(next);setNotice(next?'Delivery ligado.':'Delivery desligado. O site não aceitará novos pedidos.');}
  }
  async function action(order:Order,command:string,reason?:string) {
    const db=supabase as any
    if(!db)return
    setBusy(order.id);setError('');setNotice('')
    const {data,error:err}=await db.rpc('manage_delivery_order',{p_order_id:order.id,p_action:command,p_reason:reason||null})
    setBusy(null)
    if(err){setError(err.message||'Não foi possível atualizar o pedido.');return}
    setNotice(command==='complete'&&data?.sale_id?'Pedido concluído e venda registrada. Estoque atualizado conforme o controle dos produtos.':'Pedido atualizado: '+(labels[data?.status]||data?.status||'OK'))
    await load()
  }
  function openOrderPrint(order: Order) {
    const printTarget = window.open('', '_blank', 'width=420,height=720')
    if (!printTarget) {
      setError('O navegador bloqueou a janela da comanda. Permita pop-ups para o Gestão e tente novamente.')
      return false
    }
    try {
      printOrderTicket(order, printTarget)
      setError('')
      setNotice('Comanda aberta para impressão. Confirme a impressora POS58 e o tamanho de papel 58 mm.')
      return true
    } catch (err) {
      if (!printTarget.closed) printTarget.close()
      setError('Não foi possível preparar a comanda para impressão: ' + (err instanceof Error ? err.message : String(err)))
      return false
    }
  }
  async function acceptOrder(order: Order) {
    const db=supabase as any
    if(!db||busy===order.id)return
    // A janela é aberta diretamente no clique para evitar bloqueio de pop-up.
    const printTarget=window.open('', '_blank', 'width=420,height=720')
    if(!printTarget) {
      setError('O navegador bloqueou a janela de impressão. Permita pop-ups para este site antes de aceitar o pedido.')
      return
    }
    setBusy(order.id);setError('');setNotice('')
    const {error:acceptErr}=await db.rpc('manage_delivery_order',{p_order_id:order.id,p_action:'accept',p_reason:null})
    setBusy(null)
    if(acceptErr) {
      if(!printTarget.closed)printTarget.close()
      setError('Não foi possível aceitar o pedido: '+acceptErr.message)
      return
    }
    const printed=openOrderPrintInWindow(order,printTarget)
    setNotice(printed
      ? 'Pedido aceito. Comanda enviada à janela de impressão; confirme a impressão na POS58.'
      : 'Pedido aceito, mas a janela de impressão não foi concluída. Use “Imprimir comanda” para tentar novamente.')
    await load()
  }
  async function startPreparation(order:Order) {
    const db=supabase as any
    if(!db||busy===order.id)return
    setBusy(order.id);setError('');setNotice('')
    const {data,error:prepErr}=await db.rpc('manage_delivery_order',{p_order_id:order.id,p_action:'preparing',p_reason:null})
    setBusy(null)
    if(prepErr){setError('Não foi possível iniciar a preparação: '+prepErr.message);await load();return}
    setNotice('Pedido enviado para preparação: '+(labels[data?.status]||data?.status||'OK'))
    await load()
  }
  function openOrderPrintInWindow(order: Order, printTarget: Window) {
    try {
      printOrderTicket(order, printTarget)
      setError('')
      return true
    } catch (err) {
      if (!printTarget.closed) printTarget.close()
      setError('Pedido aceito, mas não foi possível preparar a impressão: ' + (err instanceof Error ? err.message : String(err)))
      return false
    }
  }
  const canOperate=role==='admin'||role==='caixa'
  const canPay=role==='admin'||role==='caixa'||role==='financeiro'
  const visible=orders.filter(o=>filter==='todos'?true:filter==='ativos'?!['concluido','rejeitado','cancelado'].includes(o.status):o.status===filter)
  return <>
    <div className="page-heading"><div><span className="eyebrow">OPERAÇÃO</span><h1>Pedidos do Delivery</h1><p>Pedidos do site registrados no Supabase. A comanda entra automaticamente na preparação; confira disponibilidade e pagamento antes de concluir.</p><div className="form-warning page-alert">Atenção: o estoque cadastrado é provisório (50 unidades por produto ativo) e precisa ser conferido com a quantidade física antes de aceitar pedidos. Confirme o pagamento somente depois de recebê-lo.</div></div><div className="product-heading-actions"><button className="secondary-button" onClick={async()=>{setNewOrderAlert(false);try{const A=(window as any).AudioContext||(window as any).webkitAudioContext;if(!A)throw new Error('Áudio não disponível neste navegador.');const x=audioContextRef.current??new A();audioContextRef.current=x;if(x.state==='suspended')await x.resume();playNewOrderSound(x);soundEnabledRef.current=true;setSoundEnabled(true)}catch{setError('O navegador não liberou o áudio. Toque novamente para ativar o som.')}if('Notification' in window&&Notification.permission==='default'){const permission=await Notification.requestPermission();if(permission!=='granted')setNotice('Som ativado. As notificações do navegador não foram autorizadas.')}else if(!('Notification' in window)){setNotice('Som ativado. Este navegador não oferece notificações nesta janela.')}}}>{soundEnabled?'Som ativado · testar':'Ativar e testar som'}</button><button className="secondary-button" onClick={testPrinter}>Teste de impressora</button>{role==='admin'&&<button className={`delivery-master-toggle ${deliveryEnabled?'is-on':'is-off'}`} onClick={()=>void toggleDelivery()} disabled={deliverySaving}><Bike size={17}/>{deliverySaving?'Atualizando…':deliveryEnabled?'Delivery ligado':'Delivery desligado'}</button>}<button className="secondary-button" onClick={()=>void load()} disabled={loading}>↻ Atualizar</button></div></div>
    <div className="delivery-summary"><div><strong>{orders.filter(o=>o.status==='recebido').length}</strong><span>Aguardando</span></div><div><strong>{orders.filter(o=>['aceito','em_preparacao','saiu_entrega','pronto_retirada'].includes(o.status)).length}</strong><span>Em andamento</span></div><div><strong>{orders.filter(o=>o.status==='concluido').length}</strong><span>Concluídos</span></div></div>
    {newOrderAlert&&<div className="success-message page-alert">Novo pedido recebido! Confira a lista de pedidos.</div>}<div className="toolbar"><select value={filter} onChange={e=>setFilter(e.target.value)} aria-label="Filtrar pedidos"><option value="ativos">Pedidos em aberto</option><option value="recebido">Aguardando conferência</option><option value="aceito">Aceitos</option><option value="em_preparacao">Em preparação</option><option value="saiu_entrega">Saiu para entrega</option><option value="pronto_retirada">Prontos para retirada</option><option value="concluido">Concluídos</option><option value="todos">Todos</option></select></div>
    {error&&<div className="form-error page-alert">{error}</div>}{notice&&<div className="success-message page-alert">{notice}</div>}
    {loading?<div className="delivery-order-list" aria-label="Carregando pedidos">{[1,2,3].map(n=><article className="panel asi-order-loading" key={n}><div className="asi-skeleton"/><div className="asi-skeleton"/><div className="asi-skeleton"/></article>)}</div>:visible.length===0?<div className="panel empty-state"><strong>Nenhum pedido nesta lista</strong><span>Os pedidos enviados pelo site aparecerão aqui.</span></div>:
    <div className="delivery-order-list">{visible.map(o=><article className="panel delivery-order" key={o.id}>
      <div className="delivery-order-head"><div><span className="eyebrow">{dateTime(o.created_at)} · {o.fulfillment_type==='entrega'?'ENTREGA':'RETIRADA'}</span><h2>{o.customer_name}</h2><p>{o.customer_phone}</p></div><span className={'status-pill '+(o.status==='recebido'?'warning':o.status==='concluido'?'success':'is-active')}>{labels[o.status]||o.status}</span></div>
      <div className="delivery-order-items">{o.items.map(i=><div className="delivery-order-item" key={i.id}><span>{i.quantity}× {i.product_name_snapshot}</span><strong>{money(Number(i.line_total??i.quantity*i.unit_price))}</strong></div>)}</div>
      <div className="delivery-order-total"><span>Subtotal {money(Number(o.subtotal))} · Entrega {money(Number(o.delivery_fee))} · Serviço {money(Number(o.service_fee))}</span><strong>{money(Number(o.total))}</strong></div>
      {o.address_snapshot&&<p className="delivery-address">{[o.address_snapshot.street,o.address_snapshot.number,o.address_snapshot.district,o.address_snapshot.city,o.address_snapshot.cep].filter(Boolean).join(', ')} {o.address_snapshot.extra?'· '+o.address_snapshot.extra:''}</p>}
      {o.notes&&<p className="delivery-notes">Observações: {o.notes}</p>}
      <p className="delivery-payment">Pagamento: {o.payment_method} · {o.payment_status==='pendente'?'Pendente de confirmação':o.payment_status}</p>
      {canPay&&o.payment_status==='pendente'&&!['rejeitado','cancelado'].includes(o.status)&&<div className="delivery-actions"><button className="secondary-button" disabled={busy===o.id} onClick={async()=>{if(!window.confirm('Confirma que o dinheiro/Pix/cartão foi realmente recebido? Esta ação libera a conclusão da venda.'))return;const db=supabase as any;setBusy(o.id);const {error:err}=await db.rpc('set_delivery_payment_status',{p_order_id:o.id,p_payment_status:'confirmado',p_note:'Recebimento confirmado pela equipe.'});setBusy(null);if(err)setError(err.message);else{setNotice('Recebimento confirmado.');await load()}}}>Confirmar pagamento recebido</button></div>}
      {o.sale_id&&<p className="delivery-payment">Venda vinculada: {o.sale_id}</p>}
      {canOperate&&<div className="delivery-actions">
        {o.status==='recebido'&&<><span className="status-pill warning">Aguardando aceite</span><button className="primary-button" disabled={busy===o.id} onClick={()=>void acceptOrder(o)}>Aceitar e imprimir comanda</button><button className="secondary-button danger-action" disabled={busy===o.id} onClick={()=>{const reason=window.prompt('Motivo do cancelamento/rejeição:');if(reason?.trim())void action(o,'reject',reason)}}>Rejeitar</button></>}
        {o.status==='aceito'&&<><button className="secondary-button" onClick={()=>void openOrderPrint(o)}>Imprimir comanda</button><button className="primary-button" disabled={busy===o.id} onClick={()=>void startPreparation(o)}>Iniciar preparação</button></>}
        {o.status==='em_preparacao'&&o.fulfillment_type==='entrega'&&<button className="primary-button" disabled={busy===o.id} onClick={()=>void action(o,'out_for_delivery')}>Saiu para entrega</button>}
        {o.status==='em_preparacao'&&o.fulfillment_type==='retirada'&&<button className="primary-button" disabled={busy===o.id} onClick={()=>void action(o,'ready_for_pickup')}>Pronto para retirada</button>}
        {['saiu_entrega','pronto_retirada'].includes(o.status)&&<button className="primary-button" disabled={busy===o.id||o.payment_status!=='confirmado'} title={o.payment_status!=='confirmado'?'Confirme o recebimento antes de concluir':''} onClick={()=>void action(o,'complete')}>Concluir e registrar venda</button>}
      </div>}
    </article>)}</div>}
  </>
}
