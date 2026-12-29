-- Controls whether a product is sold only against registered physical stock.
-- Existing products remain in manual-confirmation mode until counted by the store.
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS stock_control boolean NOT NULL DEFAULT false;

COMMENT ON COLUMN public.products.stock_control IS
  'When true, Delivery availability depends on recorded stock. When false, availability requires manual confirmation by store staff.';
