# Contrato de integração — Delivery V3.6

## Princípios
1. Delivery e Gestão permanecem repositórios/aplicações independentes.
2. Supabase/PostgreSQL será a camada compartilhada de integração, após validação do schema real do Delivery.
3. O Delivery não deve ser alterado durante a construção inicial da Gestão.
4. Uma entrega recebida mais de uma vez não pode gerar pedido, venda ou baixa de estoque duplicados.

## Identificação idempotente
A tabela `delivery_orders` possui restrição única em `(source, external_order_id)`. O Delivery deverá enviar um identificador externo estável por pedido. A Gestão deve inserir usando `upsert`/`on conflict` ou RPC transacional que respeite essa chave.

## Payload inicial proposto
O campo `payload` é `jsonb` e deve guardar o documento original recebido para auditoria e compatibilidade. O formato final ainda precisa ser confirmado a partir do contrato real do Delivery V3.6.

Campos mínimos a mapear:
- identificador externo do pedido;
- origem/canal;
- data de criação;
- itens: identificador do produto, quantidade, preço unitário e subtotal;
- total;
- dados de entrega/retirada necessários à operação;
- observações;
- forma/status de pagamento, quando aplicável.

## Regras que precisam ser fechadas antes da integração
- Correspondência de IDs de produtos entre Delivery e Gestão.
- Momento em que pedido passa a contar como venda.
- Política de cancelamento e estorno de estoque.
- Tratamento de alteração de pedido já recebido.
- Reprocessamento seguro de webhook/requisição.
- Fonte oficial de preço e estoque.
- Autorização de escrita: preferir Edge Function/RPC com validação, nunca expor chave `service_role` no Delivery.

## Status
Este documento é uma proposta inicial. Não afirma que os campos acima já correspondem ao payload implementado no Delivery V3.6; validar o ZIP/repositório da V3.6 antes de ativar a integração.
