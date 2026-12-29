# Estrutura inicial do Delivery — migration 0004

## Objetivo

Adicionar a estrutura persistente de pedidos do site ao banco compartilhado da Gestão, sem substituir produtos, estoque, vendas, usuários ou configurações existentes.

## Arquivos

- `supabase/migrations/0004_delivery_orders.sql`

## Tabelas criadas

### `delivery_orders`

Cabeçalho do pedido, identificação idempotente (`source` + `external_order_id`), dados mínimos do cliente, entrega/retirada, snapshots de endereço, totais, estado do pagamento, status operacional e vínculo opcional com `sales`.

### `delivery_order_items`

Itens com vínculo opcional ao produto da Gestão e snapshots de SKU/ID externo, nome, quantidade e preço. O total da linha é calculado pelo banco.

### `delivery_order_events`

Trilha de eventos para registrar mudanças de status e ações de sistema/usuário.

## Segurança

- RLS habilitado nas três tabelas.
- Leitura somente para usuários autenticados com perfil `admin`, `caixa`, `estoque` ou `financeiro`.
- Nenhuma política de escrita para `anon` ou `authenticated` nesta etapa.
- A criação e atualização de pedidos deverá ocorrer por Edge Function/RPC segura no servidor. Nunca colocar `service_role` no frontend.

## Status previstos

`recebido`, `aceito`, `em_preparacao`, `saiu_entrega`, `pronto_retirada`, `concluido`, `rejeitado`, `cancelado`.

Pagamento: `pendente`, `confirmado`, `falhou`, `estornado`.

## O que esta migration NÃO faz

- Não publica nem sincroniza catálogo.
- Não recebe pedidos do site ainda.
- Não baixa/reserva estoque.
- Não cria vendas automaticamente.
- Não altera `products`, `sales`, `sale_items` ou `stock_movements`.
- Não configura taxa de entrega nem área atendida.

Essas operações dependem das Edge Functions e das regras transacionais que serão implementadas nas próximas etapas.

## Aplicação

1. Faça backup do projeto Supabase.
2. Confira que as tabelas e constraints atuais continuam compatíveis com a auditoria de 29/12/2026.
3. Execute o SQL no Supabase SQL Editor como administrador do projeto.
4. Confirme a criação das três tabelas e a ativação de RLS.

A migration foi preparada para ser incremental e repetível em relação à criação das tabelas, índices e políticas. Ainda assim, deve ser revisada e aplicada primeiro em ambiente de teste, se disponível.

## Etapa seguinte — catálogo

Foi adicionada a Edge Function `supabase/functions/delivery-catalog/index.ts` e sua configuração em `supabase/config.toml`. Ela consulta `products`, `categories` e `product_stock` e retorna o formato esperado pelo `delivery-sync.js` do Delivery. A função ainda precisa ser publicada no projeto Supabase e testada no domínio do GitHub Pages; sua presença no repositório não significa que esteja ativa em produção.
