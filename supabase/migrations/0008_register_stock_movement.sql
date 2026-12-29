-- Serialize manual inventory movements per product to avoid stale-balance adjustments.
-- SECURITY INVOKER preserves the existing products/stock_movements RLS policies.

CREATE OR REPLACE FUNCTION public.register_stock_movement(
  p_product_id uuid,
  p_movement_type text,
  p_quantity integer,
  p_note text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path TO 'public'
AS $function$
DECLARE
  v_stock integer;
  v_delta integer;
  v_new_stock integer;
BEGIN
  IF auth.uid() IS NULL
     OR COALESCE(public.current_role_name() NOT IN ('admin', 'estoque'), TRUE) THEN
    RAISE EXCEPTION 'sem permissão para registrar movimentações de estoque'
      USING errcode = '42501';
  END IF;

  IF p_movement_type NOT IN ('entrada', 'perda', 'ajuste') THEN
    RAISE EXCEPTION 'tipo de movimentação inválido';
  END IF;

  IF p_quantity IS NULL
     OR (p_movement_type = 'ajuste' AND p_quantity < 0)
     OR (p_movement_type <> 'ajuste' AND p_quantity <= 0) THEN
    RAISE EXCEPTION 'quantidade inválida';
  END IF;

  -- Serialize all manual inventory changes for this product.
  PERFORM 1
  FROM public.products p
  WHERE p.id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'produto não encontrado';
  END IF;

  SELECT COALESCE(sum(sm.quantity), 0)::integer
    INTO v_stock
  FROM public.stock_movements sm
  WHERE sm.product_id = p_product_id;

  IF p_movement_type = 'entrada' THEN
    v_delta := p_quantity;
  ELSIF p_movement_type = 'perda' THEN
    v_delta := -p_quantity;
  ELSE
    v_delta := p_quantity - v_stock;
  END IF;

  IF v_delta = 0 THEN
    RAISE EXCEPTION 'a quantidade informada já corresponde ao saldo atual';
  END IF;

  v_new_stock := v_stock + v_delta;
  IF v_new_stock < 0 THEN
    RAISE EXCEPTION 'estoque insuficiente. Saldo atual: %, saída solicitada: %',
      v_stock, p_quantity;
  END IF;

  INSERT INTO public.stock_movements (
    product_id, movement_type, quantity, note, created_by
  )
  VALUES (
    p_product_id,
    p_movement_type,
    v_delta,
    COALESCE(NULLIF(trim(p_note), ''), CASE
      WHEN p_movement_type = 'entrada' THEN 'Entrada manual de estoque'
      WHEN p_movement_type = 'perda' THEN 'Saída manual / perda / avaria'
      ELSE 'Ajuste de inventário'
    END),
    auth.uid()
  );

  RETURN v_new_stock;
END;
$function$;

REVOKE EXECUTE ON FUNCTION public.register_stock_movement(uuid, text, integer, text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.register_stock_movement(uuid, text, integer, text)
  TO authenticated;
