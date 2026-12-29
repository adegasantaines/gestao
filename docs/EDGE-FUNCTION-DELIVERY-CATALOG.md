# Edge Function — delivery-catalog

## Objetivo

Disponibilizar ao Delivery o catálogo oficial da Gestão, sem expor a chave `service_role`.

## Fonte dos dados

- `products`: SKU, nome, preço, categoria e status ativo.
- `categories`: nome da categoria.
- `product_stock`: saldo calculado pelo banco.

O endpoint retorna `id` e `sku` com o SKU usado pelo catálogo local (`p001`, `p002` etc.), além de `name`, `price`, `category`, `active` e `available`. Imagens, detalhes, variantes e outros metadados locais permanecem no Delivery e são combinados pelo `delivery-sync.js`.

Produtos inativos não são retornados. Produtos ativos sem saldo positivo ou sem preço positivo são retornados como `active: false`, para que o frontend atual não permita adicioná-los ao carrinho.

## Segurança

- A função é pública e somente de leitura; por isso `verify_jwt = false`.
- A chave `SUPABASE_SERVICE_ROLE_KEY` é lida somente no ambiente da Edge Function.
- CORS permite o domínio publicado `https://adegasantaines.github.io`.
- Não adicionar a service role ao Delivery, ao GitHub Pages ou a variáveis `VITE_*`.
- CORS não substitui autenticação; como o catálogo é público, os dados retornados devem ser considerados públicos.

## Configuração e publicação

No diretório raiz do projeto Gestão, configure o segredo no projeto Supabase (se ainda não estiver configurado):

```bash
supabase secrets set SUPABASE_SERVICE_ROLE_KEY=SEU_SERVICE_ROLE_KEY
```

A URL `SUPABASE_URL` é disponibilizada automaticamente no ambiente das Edge Functions do Supabase. Em seguida, publique:

```bash
supabase functions deploy delivery-catalog
```

A função depende das tabelas/views já existentes `products`, `categories` e `product_stock`.

## Teste após publicação

```bash
curl -i \
  'https://grxznjgqayvndovikjwj.supabase.co/functions/v1/delivery-catalog' \
  -H 'apikey: SUA_CHAVE_PUBLICAVEL' \
  -H 'Authorization: Bearer SUA_CHAVE_PUBLICAVEL' \
  -H 'Origin: https://adegasantaines.github.io'
```

A resposta esperada é HTTP 200 com um array JSON. Cada item deve conter `id`, `sku`, `name`, `price`, `category`, `active` e `available`.

## Limitação desta etapa

Esta função somente publica o catálogo. Ela não recebe pedidos, não reserva/baixa estoque e não registra vendas. Essas operações serão implementadas em funções separadas com transações e idempotência.
