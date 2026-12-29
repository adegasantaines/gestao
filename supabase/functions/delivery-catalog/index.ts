import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const ALLOWED_ORIGIN = 'https://adegasantaines.github.io';
const corsHeaders = {
  'Access-Control-Allow-Origin': ALLOWED_ORIGIN,
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'GET, OPTIONS',
  'Access-Control-Max-Age': '86400',
  'Vary': 'Origin',
};

function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...corsHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'public, max-age=30, s-maxage=30',
      ...extraHeaders,
    },
  });
}

Deno.serve(async (req) => {
  const origin = req.headers.get('origin');
  if (origin && origin !== ALLOWED_ORIGIN) {
    return json({ error: 'Origem não permitida.' }, 403);
  }

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== 'GET') return json({ error: 'Método não permitido.' }, 405, { Allow: 'GET, OPTIONS' });

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    console.error('[delivery-catalog] Variáveis de ambiente ausentes.');
    return json({ error: 'Serviço temporariamente indisponível.' }, 500);
  }

  const db = createClient(supabaseUrl, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Produtos inativos não são publicados no catálogo do Delivery.
  const { data: products, error: productsError } = await db
    .from('products')
    .select('id, sku, name, sale_price, active, category_id, stock_control')
    .eq('active', true)
    .not('sku', 'is', null)
    .order('name', { ascending: true });

  if (productsError) {
    console.error('[delivery-catalog] Erro ao consultar produtos:', productsError.message);
    return json({ error: 'Não foi possível consultar o catálogo.' }, 500);
  }

  const rows = products ?? [];
  if (rows.length === 0) return json([]);

  const productIds = rows.map((product) => product.id);
  const categoryIds = [...new Set(rows.map((product) => product.category_id).filter(Boolean))];

  const { data: stockRows, error: stockError } = await db
    .from('product_stock')
    .select('id, stock')
    .in('id', productIds);

  // Falhar fechado: uma falha de leitura não deve anunciar disponibilidade falsa.
  if (stockError) {
    console.error('[delivery-catalog] Erro ao consultar estoque:', stockError.message);
    return json({ error: 'Não foi possível consultar a disponibilidade dos produtos.' }, 500);
  }

  let categoryRows: Array<{ id: string; name: string }> = [];
  if (categoryIds.length > 0) {
    const { data, error } = await db.from('categories').select('id, name').in('id', categoryIds);
    if (error) {
      console.error('[delivery-catalog] Erro ao consultar categorias:', error.message);
      return json({ error: 'Não foi possível consultar as categorias.' }, 500);
    }
    categoryRows = data ?? [];
  }

  const stockByProductId = new Map((stockRows ?? []).map((row) => [row.id, Number(row.stock ?? 0)]));
  const categoryById = new Map(categoryRows.map((row) => [row.id, row.name]));

  const catalog = rows
    .filter((product) => typeof product.sku === 'string' && product.sku.trim().length > 0)
    .map((product) => {
      const stock = stockByProductId.get(product.id) ?? 0;
      const price = Number(product.sale_price);
      const validPrice = Number.isFinite(price) && price > 0;
      const stockControl = product.stock_control === true;
      const inStock = Number.isFinite(stock) && stock > 0;
      const available = validPrice && (!stockControl || inStock);

      return {
        id: product.sku!.trim(),
        sku: product.sku!.trim(),
        name: product.name,
        price: Number.isFinite(price) ? price : null,
        category: categoryById.get(product.category_id) ?? 'Outros',
        // Compatibilidade com o frontend existente: indisponível não entra no carrinho.
        active: available,
        available,
        stock_control: stockControl,
        stock_status: stockControl ? (inStock ? 'available' : 'out_of_stock') : 'manual_check',
        requires_stock_confirmation: !stockControl,
      };
    });

  return json(catalog);
});
