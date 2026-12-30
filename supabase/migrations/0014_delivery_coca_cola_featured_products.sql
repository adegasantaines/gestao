-- Coloca quatro opções Coca-Cola no catálogo público do Delivery pelo preço solicitado.
UPDATE public.products
SET name='Coca-Cola lata 350 ml',
    sale_price=12.00,
    active=true,
    delivery_enabled=true,
    category_id='130805c7-c672-59e8-92ee-c5fac37d24a4'
WHERE sku='p049';

INSERT INTO public.products (sku,name,category_id,sale_price,cost_price,min_stock,active,stock_control,delivery_enabled,image_url)
VALUES
 ('COCA-ZERO-LATA','Coca-Cola Zero lata 350 ml','130805c7-c672-59e8-92ee-c5fac37d24a4',12.00,0,0,true,false,true,NULL),
 ('COCA-2L','Coca-Cola 2 litros','130805c7-c672-59e8-92ee-c5fac37d24a4',12.00,0,0,true,false,true,NULL),
 ('COCA-ZERO-2L','Coca-Cola Zero 2 litros','130805c7-c672-59e8-92ee-c5fac37d24a4',12.00,0,0,true,false,true,NULL)
ON CONFLICT (sku) DO UPDATE SET
 name=EXCLUDED.name, category_id=EXCLUDED.category_id, sale_price=EXCLUDED.sale_price,
 active=true, delivery_enabled=true, stock_control=false;
