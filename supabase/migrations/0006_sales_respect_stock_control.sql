-- Keep point-of-sale stock behavior aligned with each product's stock_control setting.
-- Controlled products are checked and decremented. Manual-confirmation products
-- remain saleable without a recorded balance and do not create fictional stock movements.

CREATE OR REPLACE FUNCTION public.create_sale(p_items jsonb, p_payment_method text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_sale_id uuid;
  v_stock integer;
  v_stock_control boolean;
  r record;
BEGIN
  IF public.current_role_name() NOT IN ('admin', 'caixa') THEN
    RAISE EXCEPTION 'sem permissão para registrar vendas' USING errcode = '42501';
  END IF;

  IF p_payment_method NOT IN ('dinheiro', 'pix', 'debito', 'credito') THEN
    RAISE EXCEPTION 'forma de pagamento inválida';
  END IF;

  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'venda sem itens';
  END IF;

  -- Lock each product row while validating. This serializes competing sales
  -- and keeps stock_control from changing between validation and recording.
  FOR r IN
    SELECT (x->>'product_id')::uuid AS product_id,
           sum((x->>'quantity')::integer) AS qty
    FROM jsonb_array_elements(p_items) AS x
    GROUP BY 1
  LOOP
    IF r.qty IS NULL OR r.qty <= 0 THEN
      RAISE EXCEPTION 'quantidade inválida';
    END IF;

    SELECT p.stock_control
      INTO v_stock_control
    FROM public.products p
    WHERE p.id = r.product_id AND p.active IS TRUE
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'produto inexistente ou inativo: %', r.product_id;
    END IF;

    -- Only products explicitly configured for physical inventory are blocked
    -- by a zero/insufficient registered balance.
    IF v_stock_control IS TRUE THEN
      SELECT COALESCE(sum(sm.quantity), 0)::integer
        INTO v_stock
      FROM public.stock_movements sm
      WHERE sm.product_id = r.product_id;

      IF v_stock < r.qty THEN
        RAISE EXCEPTION 'estoque insuficiente para o produto % (disponível: %, pedido: %)',
          r.product_id, v_stock, r.qty;
      END IF;
    END IF;
  END LOOP;

  INSERT INTO public.sales (payment_method, created_by)
  VALUES (p_payment_method, auth.uid())
  RETURNING id INTO v_sale_id;

  FOR r IN
    SELECT (x->>'product_id')::uuid AS product_id,
           sum((x->>'quantity')::integer) AS qty
    FROM jsonb_array_elements(p_items) AS x
    GROUP BY 1
  LOOP
    INSERT INTO public.sale_items (sale_id, product_id, quantity, unit_price)
    SELECT v_sale_id, p.id, r.qty, p.sale_price
    FROM public.products p
    WHERE p.id = r.product_id;

    -- Do not write stock movements for products managed by manual confirmation.
    INSERT INTO public.stock_movements (product_id, movement_type, quantity, reference_id, created_by)
    SELECT r.product_id, 'saida_venda', -r.qty, v_sale_id, auth.uid()
    FROM public.products p
    WHERE p.id = r.product_id AND p.stock_control IS TRUE;
  END LOOP;

  UPDATE public.sales
  SET total = (
    SELECT COALESCE(sum(quantity * unit_price), 0)
    FROM public.sale_items
    WHERE sale_id = v_sale_id
  )
  WHERE id = v_sale_id;

  RETURN v_sale_id;
END;
$function$;

CREATE OR REPLACE FUNCTION public.cancel_sale(p_sale_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  v_status text;
BEGIN
  IF public.current_role_name() <> 'admin' THEN
    RAISE EXCEPTION 'apenas administradores podem cancelar vendas' USING errcode = '42501';
  END IF;

  SELECT status
    INTO v_status
  FROM public.sales
  WHERE id = p_sale_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'venda não encontrada';
  END IF;

  IF v_status <> 'concluida' THEN
    RAISE EXCEPTION 'venda já cancelada';
  END IF;

  UPDATE public.sales
  SET status = 'cancelada',
      cancelled_by = auth.uid(),
      cancelled_at = now()
  WHERE id = p_sale_id;

  -- Reverse only quantities that this sale actually removed from controlled stock.
  -- This works even if the product's stock_control setting changed after the sale.
  INSERT INTO public.stock_movements (product_id, movement_type, quantity, reference_id, created_by)
  SELECT si.product_id, 'cancelamento_venda', si.quantity, p_sale_id, auth.uid()
  FROM public.sale_items si
  WHERE si.sale_id = p_sale_id
    AND EXISTS (
      SELECT 1
      FROM public.stock_movements sm
      WHERE sm.product_id = si.product_id
        AND sm.reference_id = p_sale_id
        AND sm.movement_type = 'saida_venda'
    );
END;
$function$;
