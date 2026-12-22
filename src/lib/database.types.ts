export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export interface Database {
  public: {
    Tables: {
      profiles: { Row: { id: string; full_name: string | null; role_id: string | null; created_at: string }; Insert: { id: string; full_name?: string | null; role_id?: string | null }; Update: { full_name?: string | null; role_id?: string | null } }
      roles: { Row: { id: string; name: string; description: string | null }; Insert: { id?: string; name: string; description?: string | null }; Update: { name?: string; description?: string | null } }
      categories: { Row: { id: string; name: string; active: boolean; created_at: string }; Insert: { id?: string; name: string; active?: boolean }; Update: { name?: string; active?: boolean } }
      products: { Row: { id: string; category_id: string | null; name: string; sku: string | null; sale_price: number; cost_price: number | null; stock_quantity: number; active: boolean; created_at: string }; Insert: { id?: string; category_id?: string | null; name: string; sku?: string | null; sale_price: number; cost_price?: number | null; stock_quantity?: number; active?: boolean }; Update: { category_id?: string | null; name?: string; sku?: string | null; sale_price?: number; cost_price?: number | null; stock_quantity?: number; active?: boolean } }
      stock_movements: { Row: { id: string; product_id: string; movement_type: string; quantity: number; reason: string | null; created_at: string }; Insert: { id?: string; product_id: string; movement_type: string; quantity: number; reason?: string | null }; Update: never }
      suppliers: { Row: { id: string; name: string; document: string | null; phone: string | null; created_at: string }; Insert: { id?: string; name: string; document?: string | null; phone?: string | null }; Update: { name?: string; document?: string | null; phone?: string | null } }
      purchases: { Row: { id: string; supplier_id: string | null; total: number; purchased_at: string; created_at: string }; Insert: { id?: string; supplier_id?: string | null; total: number; purchased_at?: string }; Update: { supplier_id?: string | null; total?: number; purchased_at?: string } }
      purchase_items: { Row: { id: string; purchase_id: string; product_id: string; quantity: number; unit_cost: number }; Insert: { id?: string; purchase_id: string; product_id: string; quantity: number; unit_cost: number }; Update: never }
      cash_sessions: { Row: { id: string; opened_by: string; closed_by: string | null; opening_amount: number; closing_amount: number | null; status: string; opened_at: string; closed_at: string | null }; Insert: { id?: string; opened_by: string; opening_amount: number; status?: string }; Update: { closed_by?: string | null; closing_amount?: number | null; status?: string; closed_at?: string | null } }
      sales: { Row: { id: string; cash_session_id: string | null; user_id: string | null; total: number; status: string; payment_method: string | null; created_at: string }; Insert: { id?: string; cash_session_id?: string | null; user_id?: string | null; total: number; status?: string; payment_method?: string | null }; Update: { status?: string; payment_method?: string | null } }
      sale_items: { Row: { id: string; sale_id: string; product_id: string; quantity: number; unit_price: number; subtotal: number }; Insert: { id?: string; sale_id: string; product_id: string; quantity: number; unit_price: number; subtotal: number }; Update: never }
      expenses: { Row: { id: string; description: string; amount: number; category: string | null; expense_date: string; created_at: string }; Insert: { id?: string; description: string; amount: number; category?: string | null; expense_date?: string }; Update: { description?: string; amount?: number; category?: string | null; expense_date?: string } }
      delivery_orders: { Row: { id: string; external_order_id: string; source: string; status: string; total: number; payload: Json; created_at: string }; Insert: { id?: string; external_order_id: string; source: string; status?: string; total: number; payload?: Json }; Update: { status?: string } }
      audit_logs: { Row: { id: string; user_id: string | null; action: string; entity: string; entity_id: string | null; metadata: Json; created_at: string }; Insert: { id?: string; user_id?: string | null; action: string; entity: string; entity_id?: string | null; metadata?: Json }; Update: never }
    }
    Views: Record<string, never>
    Functions: Record<string, never>
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
