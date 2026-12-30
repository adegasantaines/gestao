-- Mantém as taxas do Delivery no pedido e na venda concluída.
-- Esta migration replica a alteração já aplicada no projeto de produção.
ALTER TABLE public.delivery_orders
  ADD COLUMN IF NOT EXISTS service_fee numeric(12,2) NOT NULL DEFAULT 0;

ALTER TABLE public.sales
  ADD COLUMN IF NOT EXISTS service_fee numeric(12,2) NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.delivery_orders'::regclass
      AND conname='delivery_orders_service_fee_check'
  ) THEN
    ALTER TABLE public.delivery_orders
      ADD CONSTRAINT delivery_orders_service_fee_check CHECK (service_fee >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.sales'::regclass
      AND conname='sales_service_fee_check'
  ) THEN
    ALTER TABLE public.sales
      ADD CONSTRAINT sales_service_fee_check CHECK (service_fee >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid='public.delivery_orders'::regclass
      AND conname='delivery_orders_total_matches_check'
  ) THEN
    ALTER TABLE public.delivery_orders
      ADD CONSTRAINT delivery_orders_total_matches_check
      CHECK (total = subtotal + delivery_fee + service_fee);
  END IF;
END $$;

CREATE OR REPLACE FUNCTION public.manage_delivery_order(
  p_order_id uuid,
  p_action text,
  p_reason text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  o public.delivery_orders%ROWTYPE;
  v_role text;
  v_next text;
  v_sale uuid;
  v_total numeric(14,2);
  r record;
  v_payment text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Sessão obrigatória' USING errcode='42501';
  END IF;

  v_role := public.current_role_name();
  IF v_role IS NULL OR v_role NOT IN ('admin','caixa','estoque') THEN
    RAISE EXCEPTION 'Sem permissão' USING errcode='42501';
  END IF;

  SELECT * INTO o
  FROM public.delivery_orders
  WHERE id=p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN RAISE EXCEPTION 'Pedido não encontrado'; END IF;

  IF p_action='accept' THEN
    IF v_role NOT IN ('admin','caixa') OR o.status<>'recebido' THEN
      RAISE EXCEPTION 'Pedido não pode ser aceito neste estado';
    END IF;
    IF EXISTS(
      SELECT 1
      FROM public.delivery_order_items i
      LEFT JOIN public.products p ON p.id=i.product_id
      WHERE i.delivery_order_id=p_order_id
        AND (p.id IS NULL OR p.active IS NOT TRUE)
    ) THEN
      RAISE EXCEPTION 'Há produto inativo ou removido no pedido';
    END IF;
    IF EXISTS(
      SELECT 1
      FROM public.delivery_order_items i
      JOIN public.products p ON p.id=i.product_id
      WHERE i.delivery_order_id=p_order_id AND p.stock_control
      GROUP BY p.id
      HAVING (
        SELECT COALESCE(sum(sm.quantity),0)
        FROM public.stock_movements sm
        WHERE sm.product_id=p.id
      ) < sum(i.quantity)
    ) THEN
      RAISE EXCEPTION 'Estoque insuficiente para aceitar o pedido';
    END IF;

    v_next:='aceito';
    UPDATE public.delivery_orders
    SET status=v_next,accepted_by=auth.uid(),accepted_at=now(),updated_at=now()
    WHERE id=p_order_id;

    INSERT INTO public.delivery_order_events(
      delivery_order_id,event_type,previous_status,new_status,description,actor_id,actor_type
    ) VALUES (
      p_order_id,'accepted',o.status,v_next,
      'Disponibilidade conferida e pedido aceito.',auth.uid(),'user'
    );

  ELSIF p_action='reject' THEN
    IF v_role NOT IN ('admin','caixa') OR o.status<>'recebido' THEN
      RAISE EXCEPTION 'Somente pedidos recebidos podem ser rejeitados';
    END IF;
    IF NULLIF(trim(COALESCE(p_reason,'')),'') IS NULL THEN
      RAISE EXCEPTION 'Informe o motivo da rejeição';
    END IF;

    v_next:='rejeitado';
    UPDATE public.delivery_orders
    SET status=v_next,cancellation_reason=left(trim(p_reason),300),updated_at=now()
    WHERE id=p_order_id;

    INSERT INTO public.delivery_order_events(
      delivery_order_id,event_type,previous_status,new_status,description,actor_id,actor_type
    ) VALUES (
      p_order_id,'rejected',o.status,v_next,left(trim(p_reason),300),auth.uid(),'user'
    );

  ELSIF p_action IN ('preparing','out_for_delivery','ready_for_pickup','complete') THEN
    IF v_role NOT IN ('admin','caixa') THEN RAISE EXCEPTION 'Sem permissão'; END IF;

    IF p_action='preparing' AND o.status='aceito' THEN
      v_next:='em_preparacao';
    ELSIF p_action='out_for_delivery' AND o.status='em_preparacao' AND o.fulfillment_type='entrega' THEN
      v_next:='saiu_entrega';
    ELSIF p_action='ready_for_pickup' AND o.status='em_preparacao' AND o.fulfillment_type='retirada' THEN
      v_next:='pronto_retirada';
    ELSIF p_action='complete'
      AND ((o.status='saiu_entrega' AND o.fulfillment_type='entrega')
        OR (o.status='pronto_retirada' AND o.fulfillment_type='retirada')) THEN

      IF o.payment_status<>'confirmado' THEN
        RAISE EXCEPTION 'Confirme o recebimento do pagamento antes de concluir a venda';
      END IF;

      FOR r IN
        SELECT p.id,p.stock_control,sum(i.quantity)::integer qty
        FROM public.delivery_order_items i
        JOIN public.products p ON p.id=i.product_id
        WHERE i.delivery_order_id=p_order_id
        GROUP BY p.id,p.stock_control
        ORDER BY p.id
      LOOP
        PERFORM 1 FROM public.products WHERE id=r.id AND active IS TRUE FOR UPDATE;
        IF NOT FOUND THEN
          RAISE EXCEPTION 'Produto inativo/removido; pedido não pode ser concluído';
        END IF;
        IF r.stock_control AND (
          SELECT COALESCE(sum(sm.quantity),0)
          FROM public.stock_movements sm
          WHERE sm.product_id=r.id
        ) < r.qty THEN
          RAISE EXCEPTION 'Estoque insuficiente para concluir o pedido';
        END IF;
      END LOOP;

      v_payment:=CASE
        WHEN lower(o.payment_method) LIKE '%pix%' THEN 'pix'
        WHEN lower(o.payment_method) LIKE '%débito%' OR lower(o.payment_method) LIKE '%debito%' THEN 'debito'
        WHEN lower(o.payment_method) LIKE '%crédito%' OR lower(o.payment_method) LIKE '%credito%' THEN 'credito'
        ELSE 'dinheiro'
      END;

      INSERT INTO public.sales(payment_method,created_by,delivery_fee,service_fee)
      VALUES (
        v_payment,auth.uid(),
        CASE WHEN o.fulfillment_type='entrega' THEN COALESCE(o.delivery_fee,0) ELSE 0 END,
        COALESCE(o.service_fee,0)
      )
      RETURNING id INTO v_sale;

      INSERT INTO public.sale_items(sale_id,product_id,quantity,unit_price)
      SELECT v_sale,i.product_id,sum(i.quantity)::integer,min(i.unit_price)
      FROM public.delivery_order_items i
      WHERE i.delivery_order_id=p_order_id AND i.product_id IS NOT NULL
      GROUP BY i.product_id;

      INSERT INTO public.stock_movements(product_id,movement_type,quantity,reference_id,created_by)
      SELECT i.product_id,'saida_venda',-sum(i.quantity)::integer,v_sale,auth.uid()
      FROM public.delivery_order_items i
      JOIN public.products p ON p.id=i.product_id AND p.stock_control IS TRUE
      WHERE i.delivery_order_id=p_order_id
      GROUP BY i.product_id;

      SELECT COALESCE(sum(quantity*unit_price),0)
        + COALESCE((SELECT delivery_fee FROM public.sales WHERE id=v_sale),0)
        + COALESCE((SELECT service_fee FROM public.sales WHERE id=v_sale),0)
      INTO v_total
      FROM public.sale_items
      WHERE sale_id=v_sale;

      UPDATE public.sales SET total=v_total WHERE id=v_sale;

      v_next:='concluido';
      UPDATE public.delivery_orders
      SET status=v_next,sale_id=v_sale,completed_at=now(),updated_at=now()
      WHERE id=p_order_id;

      INSERT INTO public.delivery_order_events(
        delivery_order_id,event_type,previous_status,new_status,description,actor_id,actor_type,metadata
      ) VALUES (
        p_order_id,'completed',o.status,v_next,
        'Venda registrada com taxas discriminadas; estoque baixado conforme controle dos produtos.',
        auth.uid(),'user',
        jsonb_build_object('sale_id',v_sale,'service_fee',o.service_fee,'delivery_fee',o.delivery_fee)
      );

      RETURN jsonb_build_object('id',p_order_id,'status',v_next,'sale_id',v_sale);
    ELSE
      RAISE EXCEPTION 'Transição de status inválida';
    END IF;

    UPDATE public.delivery_orders SET status=v_next,updated_at=now() WHERE id=p_order_id;
    INSERT INTO public.delivery_order_events(
      delivery_order_id,event_type,previous_status,new_status,description,actor_id,actor_type
    ) VALUES (
      p_order_id,'status_changed',o.status,v_next,'Status atualizado pela Gestão.',auth.uid(),'user'
    );
  ELSE
    RAISE EXCEPTION 'Ação inválida';
  END IF;

  RETURN jsonb_build_object('id',p_order_id,'status',v_next);
END;
$function$;
