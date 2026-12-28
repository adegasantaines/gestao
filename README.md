# Adega Santa Inês — Gestão (base inicial)

Aplicação inicial em React + Vite + TypeScript, preparada para Supabase e instalação como PWA.

## Requisitos
- Node.js 20 ou superior (recomendado).
- Projeto Supabase.
- Credenciais públicas `Project URL` e `anon/public key`.

## Instalação
```bash
npm install
cp .env.example .env.local
```
Edite `.env.local`:
```env
VITE_SUPABASE_URL=https://SEU-PROJETO.supabase.co
VITE_SUPABASE_ANON_KEY=SUA_CHAVE_ANON_PUBLICA
```

## Banco de dados
Execute `supabase/migrations/0001_initial_schema.sql` no SQL Editor do Supabase, após revisar as políticas RLS para o ambiente.

Para criar o primeiro administrador:
1. Crie o usuário em Authentication > Users.
2. Localize o UUID do usuário.
3. Atribua o papel `admin` ao perfil criado:
```sql
update public.profiles
set role_id = (select id from public.roles where name = 'admin')
where id = 'UUID-DO-USUARIO';
```
Não compartilhe credenciais privadas. Não use a chave `service_role` no frontend.

## Executar
```bash
npm run dev
```
Build:
```bash
npm run build
```

## Escopo desta entrega
Esta é somente a base inicial: layout, dashboard de interface, módulos preparados, autenticação Supabase, estrutura SQL e PWA. PDV, estoque, compras, relatórios, financeiro e integração de pedidos ainda não executam operações reais. Os indicadores exibidos são placeholders; nenhum produto, preço ou credencial foi inventado.

## Pastas
```text
src/
  auth/
  components/
  hooks/
  lib/
  modules/
    dashboard/ pdv/ products/ categories/ stock/ movements/
    purchases/ suppliers/ finance/ delivery/ reports/ users/ settings/
supabase/migrations/
docs/
```

## Observação de segurança
As políticas RLS da migration são uma base de desenvolvimento, não uma configuração final de produção. Refine permissões por papel e implemente transações no banco para vendas, estoque e cancelamentos antes de operar.


## Publicação no GitHub Pages
Consulte `docs/PUBLICACAO-GITHUB-PAGES.md`. O repositório usa GitHub Actions para compilar e publicar a pasta `dist` no endereço `/gestao/`.
