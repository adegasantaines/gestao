# Módulo Produtos e Categorias

## Implementado nesta versão

- Listagem de produtos e categorias com dados do Supabase.
- Cadastro e edição de produtos usando `public.products`.
- Busca por nome/SKU, filtros por categoria e situação.
- Ativação/desativação lógica de produtos pelo campo `active`.
- Leitura do saldo pela view `public.product_stock` (não grava saldo diretamente).
- Cadastro e edição de categorias usando `public.categories`.
- Exclusão de categoria somente quando não há produtos vinculados.
- Interface de edição restrita a `admin` e `estoque`; as políticas RLS do banco continuam sendo a autorização definitiva.

## Compatibilidade e limites

- Usa as colunas já observadas no banco atual: `products(sku, name, category_id, sale_price, cost_price, min_stock, active, created_at)` e `categories(id, name)`.
- Não cria nem altera tabelas, funções, políticas, triggers ou migrations.
- Não executa movimentações de estoque. O saldo é apenas consultado na view `product_stock`.
- O banco não possui coluna de unidade, descrição, imagem ou status em categorias; esses campos não foram inventados.
- Exclusão de categoria é bloqueada no frontend quando existem produtos associados. A integridade também depende da FK do banco.
- A unicidade de SKU deve ser garantida pelo banco, caso exista constraint/índice correspondente.

## Publicação

A instalação de dependências e o build precisam ser executados no ambiente de desenvolvimento ou no GitHub Actions. Neste ambiente de preparação, `npm install` não concluiu dentro do tempo disponível; portanto, esta versão ainda precisa passar pelo build antes de ser considerada validada.
