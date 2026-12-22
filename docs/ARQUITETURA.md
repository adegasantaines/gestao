# Arquitetura — Adega Santa Inês Gestão

## Objetivo
Base inicial independente do Delivery. A aplicação de gestão usa React, Vite, TypeScript e Supabase/PostgreSQL. A integração com o Delivery V3.6 será feita por contrato de dados, sem acoplar os ciclos de deploy.

## Camadas
- `src/modules/`: módulos de negócio isolados.
- `src/components/`: layout e componentes compartilhados.
- `src/auth/`: sessão, perfil e proteção de rotas.
- `src/lib/`: cliente Supabase e tipos.
- `supabase/migrations/`: schema versionado.
- `docs/`: arquitetura e contratos.

## Segurança
- Somente `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` no frontend.
- Nunca colocar `service_role`, senha de banco ou segredo privado no navegador.
- RLS habilitada nas tabelas.
- A migration contém políticas iniciais amplas para tabelas operacionais autenticadas. Antes de produção, restringir escrita por papel e por operação, com RPCs/transações para venda, estoque, cancelamento e recebimento.
- O papel inicial é `admin` ou `operador`; a atribuição inicial do papel não é feita pelo cliente.

## Integridade financeira e estoque
- Valores monetários são `numeric(12,2)` no PostgreSQL.
- Quantidades usam `numeric(12,3)` para permitir unidades fracionadas.
- Datas são `timestamptz`.
- Operações compostas (venda + itens + baixa de estoque; cancelamento + estorno) deverão ser transacionais no banco.
- Não implementar fila de vendas offline nesta base. O PDV bloqueia operação sem conexão.

## PWA
A aplicação inclui manifest, ícones SVG e service worker gerado pelo plugin PWA. O cache serve a estrutura da aplicação; não deve ser interpretado como autorização para vender offline.
