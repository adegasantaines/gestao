# Revisão técnica — Gestão Adega Santa Inês

## Alterações aplicadas nesta versão

- `src/auth/AuthProvider.tsx`: a consulta de perfil agora lê `profiles.role` e `profiles.active`, de acordo com a estrutura confirmada no banco existente. Reconhece `admin`, `caixa`, `estoque` e `financeiro`. Usuário inativo, perfil ausente ou papel desconhecido não recebe acesso.
- `src/lib/database.types.ts`: tipos atualizados para as seis tabelas existentes e a view `product_stock`, conforme a estrutura consultada no Supabase.
- `.env.example`: exemplo sem credenciais reais.

## Não alterado

- Nenhuma migration foi executada.
- Nenhuma tabela, política RLS, função ou dado do Supabase foi alterado.
- `ProtectedRoute.tsx` foi mantido: sua regra atual de `adminOnly` continua aceitando somente `admin`.
- Nenhuma chave privada, senha ou `service_role` foi incluída.

## Limitações e pendências encontradas

1. Os módulos de negócio em `src/modules/` são telas de preparação/placeholder. Eles ainda não implementam operações de produtos, vendas, estoque, compras, financeiro ou delivery no banco.
2. O `ProtectedRoute` atualmente só oferece a distinção `adminOnly`; ainda não há matriz de permissões por módulo para `caixa`, `estoque` e `financeiro`.
3. A migration `0001_initial_schema.sql` não corresponde ao banco atual: ela define `roles`, `role_id`, `stock_quantity`, estruturas e políticas diferentes. **Não execute essa migration no projeto Supabase atual.**
4. A migration `0002_protege_papel.sql` também pressupõe a estrutura antiga (`role_id`/migration inicial) e precisa ser revisada antes de qualquer uso num banco novo.
5. A integração de pedidos ainda não foi implementada. As tabelas `customers`, `customer_addresses` e `delivery_orders` não foram criadas no banco confirmado.
6. A tipagem de relacionamentos foi mantida vazia nesta versão para não afirmar metadados de FK que não foram gerados pelo Supabase CLI. Para tipagem relacional completa, regenerar os tipos a partir do projeto real após revisão.

## Configuração local

1. Copie `.env.example` para `.env.local`.
2. Preencha `VITE_SUPABASE_URL` com a URL do projeto.
3. Preencha `VITE_SUPABASE_ANON_KEY` com a chave publishable.
4. Instale dependências com `npm install`.
5. Rode `npm run typecheck` e `npm run build`.
6. Teste login com um usuário Auth que tenha registro em `public.profiles`, `active = true` e `role` válido.

Não coloque senha PostgreSQL, `service_role` ou secret key em variáveis `VITE_*`.

## Próxima etapa recomendada

Revisar o repositório Delivery e, em seguida, desenhar uma migration nova e incremental para pedidos e integração transacional. Não reaproveitar a migration inicial antiga sem reescrevê-la para o schema atual.
