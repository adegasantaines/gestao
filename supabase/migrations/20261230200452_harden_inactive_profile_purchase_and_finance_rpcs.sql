CREATE OR REPLACE FUNCTION public.confirm_purchase(p_purchase_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_purchase public.purchases%rowtype;
  v_count integer;
  v_total numeric(14,2);
BEGIN
  IF auth.uid() IS NULL
     OR public.current_role_name() IS NULL
     OR public.current_role_name() NOT IN ('admin','estoque') THEN
    RAISE EXCEPTION 'Acesso negado para confirmar compras.' USING errcode = '42501';
  END IF;

  SELECT * INTO v_purchase FROM public.purchases WHERE id = p_purchase_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Compra não encontrada.'; END IF;
  IF v_purchase.status = 'confirmada' THEN RAISE EXCEPTION 'Esta compra já foi confirmada.'; END IF;
  IF v_purchase.status <> 'rascunho' THEN RAISE EXCEPTION 'Somente compras em rascunho podem ser confirmadas.'; END IF;

  SELECT count(*), coalesce(sum(line_total),0) INTO v_count, v_total
  FROM public.purchase_items WHERE purchase_id = p_purchase_id;
  IF v_count = 0 THEN RAISE EXCEPTION 'Adicione pelo menos um item à compra.'; END IF;

  IF EXISTS (
    SELECT 1 FROM public.purchase_items i
    LEFT JOIN public.products p ON p.id = i.product_id
    WHERE i.purchase_id = p_purchase_id AND (p.id IS NULL OR p.active IS NOT TRUE)
  ) THEN RAISE EXCEPTION 'A compra contém produto inexistente ou inativo.'; END IF;

  INSERT INTO public.stock_movements (product_id, movement_type, quantity, reference_id, note, created_by)
  SELECT i.product_id, 'entrada', i.quantity, p_purchase_id,
         'Entrada por compra' || coalesce(' - nota ' || nullif(v_purchase.invoice_number,''), ''), auth.uid()
  FROM public.purchase_items i WHERE i.purchase_id = p_purchase_id;

  UPDATE public.products p SET cost_price = i.unit_cost
  FROM public.purchase_items i
  WHERE i.purchase_id = p_purchase_id AND i.product_id = p.id AND i.update_product_cost IS TRUE;

  UPDATE public.purchases
  SET status = 'confirmada', total = v_total, confirmed_by = auth.uid(),
      confirmed_at = now(), received_at = now()
  WHERE id = p_purchase_id;
  RETURN p_purchase_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.finance_mark_expense_paid(p_expense_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE v_id uuid;
BEGIN
  IF auth.uid() IS NULL
     OR public.current_role_name() IS NULL
     OR public.current_role_name() NOT IN ('admin','financeiro') THEN
    RAISE EXCEPTION 'Acesso negado para registrar pagamentos.' USING errcode = '42501';
  END IF;

  UPDATE public.finance_expenses
  SET paid_at = now(), paid_by = auth.uid()
  WHERE id = p_expense_id AND paid_at IS NULL
  RETURNING id INTO v_id;
  IF v_id IS NULL THEN RAISE EXCEPTION 'Despesa não encontrada ou já paga.'; END IF;
  RETURN v_id;
END;
$function$;
