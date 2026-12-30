-- Remove acesso direto a funções internas SECURITY DEFINER.
-- current_role_name é usado por políticas e rotinas autenticadas; não precisa ser público.
REVOKE EXECUTE ON FUNCTION public.current_role_name() FROM anon;

-- Funções acionadas por triggers não devem ser chamadas diretamente pela API.
REVOKE EXECUTE ON FUNCTION public.guard_delivery_order_insert() FROM anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM anon, authenticated;
