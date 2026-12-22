# Orientações para agentes de desenvolvimento

- Interface, documentação e mensagens em português brasileiro.
- Moeda: BRL (R$). Datas exibidas em dd/MM/aaaa.
- Stack: React + Vite + TypeScript + Supabase/PostgreSQL.
- Não inventar produtos, preços, usuários ou credenciais.
- Não colocar `service_role` nem segredos privados no frontend.
- Não alterar o repositório/Delivery V3.6 ao trabalhar nesta Gestão.
- Não implementar vendas offline sem fila transacional/idempotente segura.
- Usar `numeric(12,2)` para dinheiro e `timestamptz` para datas.
- Operações compostas devem ser transacionais no banco.
- Antes de implementar integração, inspecionar o contrato real do Delivery V3.6.
- Não afirmar que módulos placeholder estão funcionais.
