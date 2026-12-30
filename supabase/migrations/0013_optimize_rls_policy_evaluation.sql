-- Remove sobreposição de SELECT com políticas ALL e mantém permissões equivalentes.
DROP POLICY IF EXISTS categories_write ON public.categories;
CREATE POLICY categories_insert ON public.categories FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY categories_update ON public.categories FOR UPDATE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']))
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY categories_delete ON public.categories FOR DELETE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));

DROP POLICY IF EXISTS products_write ON public.products;
CREATE POLICY products_insert ON public.products FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY products_update ON public.products FOR UPDATE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']))
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY products_delete ON public.products FOR DELETE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));

DROP POLICY IF EXISTS suppliers_write ON public.suppliers;
CREATE POLICY suppliers_insert ON public.suppliers FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY suppliers_update ON public.suppliers FOR UPDATE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']))
  WITH CHECK ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));
CREATE POLICY suppliers_delete ON public.suppliers FOR DELETE TO authenticated
  USING ((SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque']));

DROP POLICY IF EXISTS purchase_items_write_draft ON public.purchase_items;
CREATE POLICY purchase_items_insert_draft ON public.purchase_items FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id=purchase_items.purchase_id
      AND p.status='rascunho'
      AND (SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque'])
  ));
CREATE POLICY purchase_items_update_draft ON public.purchase_items FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id=purchase_items.purchase_id
      AND p.status='rascunho'
      AND (SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque'])
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id=purchase_items.purchase_id
      AND p.status='rascunho'
      AND (SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque'])
  ));
CREATE POLICY purchase_items_delete_draft ON public.purchase_items FOR DELETE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.purchases p
    WHERE p.id=purchase_items.purchase_id
      AND p.status='rascunho'
      AND (SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque'])
  ));

DROP POLICY IF EXISTS finance_expenses_insert ON public.finance_expenses;
CREATE POLICY finance_expenses_insert ON public.finance_expenses FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_role_name()) = ANY (ARRAY['admin','financeiro'])
    AND (created_by IS NULL OR created_by=(SELECT auth.uid()))
  );

DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select ON public.profiles FOR SELECT TO authenticated
  USING (id=(SELECT auth.uid()) OR (SELECT public.current_role_name())='admin');

DROP POLICY IF EXISTS purchases_insert ON public.purchases;
CREATE POLICY purchases_insert ON public.purchases FOR INSERT TO authenticated
  WITH CHECK (
    (SELECT public.current_role_name()) = ANY (ARRAY['admin','estoque'])
    AND status='rascunho'
    AND (created_by IS NULL OR created_by=(SELECT auth.uid()))
  );
