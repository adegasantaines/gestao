# Importação inicial do Delivery

Fonte: catálogo local do Delivery V3.8 (`window.CATALOG`).

- Produtos encontrados: **179**
- Categorias: **16**
- Produtos com preço válido: **160**
- Produtos sem preço válido: **19**
- Custo provisório: R$ 0,00 em todos os produtos.
- Estoque inicial: zero; nenhum movimento de estoque é criado.
- Produtos sem preço válido entram inativos e com preço de venda R$ 0,00.
- SKU preserva o ID original do Delivery (`p001`, etc.).

## Arquivos
- `importar_catalogo_delivery.sql`: importação idempotente para o schema observado.
- `catalogo_delivery.csv`: planilha de conferência/editável dos dados importados.

## Limites desta etapa
O schema atual de `products` não possui campos para imagem, descrição, variantes, personalizações ou publicação no Delivery. Esses dados não são descartados do ZIP original do Delivery, mas ainda não são gravados na tabela `products`. A sincronização e administração completa do Delivery exige criar tabelas e funções seguras no Supabase (catálogo público, pedidos, itens, variantes e RPCs de confirmação/cancelamento), além de adaptar o frontend. Não se deve conectar o Delivery diretamente a `sales` ou `stock_movements`.

O SQL usa IDs determinísticos e evita inserir registros cujo ID ou SKU já exista. Revise o CSV antes de executar. Não executa nenhuma operação no Supabase.
