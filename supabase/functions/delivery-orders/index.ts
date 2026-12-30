import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ORIGIN = 'https://adegasantaines.github.io';
const HEADERS = {
  'Access-Control-Allow-Origin': ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
};
const DELIVERY_FEE = 7;
const SERVICE_FEE = 0.99;

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}
const text = (v: unknown, max: number) => typeof v === 'string' ? v.trim().slice(0, max) : '';

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (origin !== ORIGIN) return response({ error: 'Origem não permitida.' }, 403);
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: HEADERS });
  if (req.method !== 'POST') return response({ error: 'Método não permitido.' }, 405);
  // Rate limit by the client IP observed by the edge proxy; only a SHA-256 digest is stored.
  const forwarded = req.headers.get('x-forwarded-for');
  const clientIp = req.headers.get('cf-connecting-ip') || req.headers.get('x-real-ip') ||
    (forwarded ? forwarded.split(',').pop()?.trim() : '');
  if (!clientIp) return response({ error: 'Não foi possível validar a origem da conexão. Tente novamente.' }, 503);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(clientIp));
  const ipHash = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const rateDb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: allowed, error: rateError } = await rateDb.rpc('consume_delivery_order_rate_limit', { p_ip_hash: ipHash });
  if (rateError) {
    console.error('[delivery-orders] rate limit check failed', rateError.message);
    return response({ error: 'Serviço temporariamente indisponível. Tente novamente.' }, 503);
  }
  if (allowed !== true) return response({ error: 'Muitos pedidos enviados desta conexão. Aguarde alguns minutos e tente novamente.' }, 429);

  const length = Number(req.headers.get('content-length') || 0);
  if (length > 24000) return response({ error: 'Pedido muito grande.' }, 413);

  const url = Deno.env.get('SUPABASE_URL');
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !key) return response({ error: 'Serviço indisponível.' }, 500);
  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  try {
    const body = await req.json();
    const externalId = text(body.external_order_id, 80);
    const customer = text(body.customer_name, 80);
    const phone = text(body.customer_phone, 20).replace(/\D/g, '');
    const fulfillment = body.fulfillment_type;
    const payment = text(body.payment_method, 30);
    const notes = text(body.notes, 300);
    const items = Array.isArray(body.items) ? body.items : [];

    if (!/^[a-f0-9-]{36}$/i.test(externalId)) return response({ error: 'Identificador do pedido inválido.' }, 400);
    if (customer.length < 2 || phone.length < 10 || phone.length > 13) return response({ error: 'Informe nome e telefone válidos.' }, 400);
    if (!['entrega', 'retirada'].includes(fulfillment)) return response({ error: 'Modalidade inválida.' }, 400);
    if (!['Pix', 'Débito', 'Crédito', 'Dinheiro'].includes(payment)) return response({ error: 'Forma de pagamento inválida.' }, 400);
    if (items.length < 1 || items.length > 30) return response({ error: 'Quantidade de itens inválida.' }, 400);

    const address = body.address && typeof body.address === 'object' ? {
      cep: text(body.address.cep, 9),
      street: text(body.address.street, 120),
      number: text(body.address.number, 20),
      district: text(body.address.district, 80),
      city: text(body.address.city, 80),
      extra: text(body.address.extra, 100),
    } : null;
    if (fulfillment === 'entrega' && (!address?.street || !address.number || !address.district || !address.city)) {
      return response({ error: 'Endereço de entrega incompleto.' }, 400);
    }

    // Idempotency: retries from the same browser submission return the same order.
    const { data: existing } = await db.from('delivery_orders').select('id,status,total')
      .eq('source', 'site').eq('external_order_id', externalId).maybeSingle();
    if (existing) return response({ ok: true, duplicate: true, order: existing });

    const normalized = items.map((item: any) => ({
      sku: text(item?.sku, 40),
      variant: text(item?.variant, 100),
      quantity: Number(item?.quantity),
    }));
    if (normalized.some((item: any) => !item.sku || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99)) {
      return response({ error: 'Um ou mais itens têm quantidade ou código inválido.' }, 400);
    }
    const quantities = new Map<string, number>();
    for (const item of normalized) {
      const next = (quantities.get(item.sku) || 0) + item.quantity;
      if (next > 99) return response({ error: 'A quantidade total de um produto excede o limite permitido.' }, 400);
      quantities.set(item.sku, next);
    }

    const skus = [...new Set(normalized.map((item: any) => item.sku))];
    const { data: products, error: productError } = await db.from('products')
      .select('id,sku,name,sale_price,active,stock_control,delivery_enabled')
      .in('sku', skus);
    if (productError) throw productError;
    const bySku = new Map((products || []).map((p: any) => [p.sku, p]));
    if (skus.some((sku) => !bySku.has(sku))) return response({ error: 'Um produto não está mais disponível. Atualize o catálogo.' }, 409);

    for (const [sku, quantity] of quantities) {
      const p: any = bySku.get(sku);
      if (!p.active || p.delivery_enabled === false) return response({ error: 'Um produto não está disponível no Delivery. Atualize a sacola.' }, 409);
      if (p.stock_control) {
        const { data: stockRow, error } = await db.from('product_stock').select('stock').eq('id', p.id).maybeSingle();
        if (error) throw error;
        if (Number(stockRow?.stock || 0) < quantity) return response({ error: 'Estoque insuficiente para ' + p.name + '. Atualize a sacola.' }, 409);
      }
    }

    const itemRows = normalized.map((item: any) => {
      const p: any = bySku.get(item.sku);
      const price = Number(p.sale_price);
      return {
        product_id: p.id,
        external_product_id: item.variant ? item.sku + '|' + item.variant : item.sku,
        product_name_snapshot: p.name + (item.variant ? ' — ' + item.variant : ''),
        quantity: item.quantity,
        unit_price: price,
      };
    });
    const subtotal = Math.round(itemRows.reduce((sum: number, item: any) => sum + item.quantity * item.unit_price, 0) * 100) / 100;
    const fee = fulfillment === 'entrega' ? DELIVERY_FEE : 0;
    const serviceFee = SERVICE_FEE;
    const total = Math.round((subtotal + fee + serviceFee) * 100) / 100;

    const payload = {
      source: 'site',
      external_order_id: externalId,
      customer_name: customer,
      customer_phone: phone,
      fulfillment_type: fulfillment,
      payment_method: payment,
      address_snapshot: address,
      notes,
      items: normalized,
      submitted_at: new Date().toISOString(),
    };
    const { data: order, error: orderError } = await db.from('delivery_orders').insert({
      source: 'site', external_order_id: externalId, customer_name: customer,
      customer_phone: phone, fulfillment_type: fulfillment, status: 'recebido',
      payment_method: payment, payment_status: 'pendente',
      subtotal, delivery_fee: fee, service_fee: serviceFee, total,
      address_snapshot: address, notes, payload,
    }).select('id,status,total').single();
    if (orderError) {
      if (orderError.code === '23505') {
        const { data: duplicate } = await db.from('delivery_orders').select('id,status,total')
          .eq('source', 'site').eq('external_order_id', externalId).single();
        if (duplicate) return response({ ok: true, duplicate: true, order: duplicate });
      }
      throw orderError;
    }

    const { error: itemsError } = await db.from('delivery_order_items').insert(
      itemRows.map((item: any) => ({ ...item, delivery_order_id: order.id })),
    );
    if (itemsError) {
      await db.from('delivery_orders').delete().eq('id', order.id);
      throw itemsError;
    }
    const { error: eventError } = await db.from('delivery_order_events').insert({
      delivery_order_id: order.id, event_type: 'received', new_status: 'recebido',
      description: 'Pedido recebido pelo site; aguardando conferência da adega.',
      actor_type: 'system', metadata: { item_count: itemRows.length },
    });
    if (eventError) {
      await db.from('delivery_orders').delete().eq('id', order.id);
      throw eventError;
    }
    return response({ ok: true, duplicate: false, order });
  } catch (error) {
    console.error('[delivery-orders] request failed', error);
    return response({ error: 'Não foi possível registrar o pedido. Tente novamente ou fale com a adega.' }, 500);
  }
});
