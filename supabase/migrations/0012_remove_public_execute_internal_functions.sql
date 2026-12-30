-- Remove EXECUTE herdado do papel PUBLIC em funções internas SECURITY DEFINER.
-- A função de papel continua disponível para usuários autenticados porque as políticas/RPCs dependem dela.
REVOKE EXECUTE ON FUNCTION public.current_role_name() FROM PUBLIC, anon;

-- Rotinas de trigger não são endpoints RPC e não precisam de EXECUTE direto por clientes.
REVOKE EXECUTE ON FUNCTION public.guard_delivery_order_insert() FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
