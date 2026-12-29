export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

/**
 * Tipos alinhados ao schema observado no projeto Supabase em 28/12/2026.
 * Não inclui tabelas ainda não criadas (delivery_orders, customers etc.).
 */
export interface Database {
  public: {
    Tables: {
      categories: {
        Row: { id: string; name: string }
        Insert: { id?: string; name: string }
        Update: { name?: string }
        Relationships: []
      }
      products: {
        Row: {
          id: string
          sku: string | null
          name: string
          category_id: string | null
          sale_price: number
          cost_price: number
          min_stock: number
          active: boolean
          stock_control: boolean
          delivery_enabled: boolean
          image_url: string | null
          created_at: string
        }
        Insert: {
          id?: string
          sku?: string | null
          name: string
          category_id?: string | null
          sale_price: number
          cost_price: number
          min_stock: number
          active: boolean
          stock_control?: boolean
          delivery_enabled?: boolean
          image_url?: string | null
          created_at?: string
        }
        Update: {
          sku?: string | null
          name?: string
          category_id?: string | null
          sale_price?: number
          cost_price?: number
          min_stock?: number
          active?: boolean
          stock_control?: boolean
          delivery_enabled?: boolean
          image_url?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          id: string
          full_name: string
          role: string
          active: boolean
          created_at: string
        }
        Insert: {
          id: string
          full_name: string
          role: string
          active: boolean
          created_at?: string
        }
        Update: {
          full_name?: string
          role?: string
          active?: boolean
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          id: string
          sale_id: string
          product_id: string
          quantity: number
          unit_price: number
        }
        Insert: {
          id?: string
          sale_id: string
          product_id: string
          quantity: number
          unit_price: number
        }
        Update: {
          quantity?: number
          unit_price?: number
        }
        Relationships: []
      }
      sales: {
        Row: {
          id: string
          number: number
          status: string
          payment_method: string
          payment_brand: string | null
          payment_brand: string | null
          total: number
          created_by: string | null
          created_at: string
          cancelled_by: string | null
          cancelled_at: string | null
        }
        Insert: {
          id?: string
          number: number
          status: string
          payment_method: string
          total: number
          created_by?: string | null
          created_at?: string
          cancelled_by?: string | null
          cancelled_at?: string | null
        }
        Update: {
          status?: string
          payment_method?: string
          payment_brand?: string | null
          total?: number
          cancelled_by?: string | null
          cancelled_at?: string | null
        }
        Relationships: []
      }
      suppliers: {
        Row: { id: string; name: string; document: string | null; phone: string | null; email: string | null; notes: string | null; active: boolean; created_at: string; created_by: string | null }
        Insert: { id?: string; name: string; document?: string | null; phone?: string | null; email?: string | null; notes?: string | null; active?: boolean; created_at?: string; created_by?: string | null }
        Update: { name?: string; document?: string | null; phone?: string | null; email?: string | null; notes?: string | null; active?: boolean }
        Relationships: []
      }
      purchases: {
        Row: { id: string; supplier_id: string | null; supplier_name: string | null; invoice_number: string | null; invoice_key: string | null; purchased_at: string; received_at: string | null; status: string; total: number; attachment_path: string | null; created_by: string | null; confirmed_by: string | null; confirmed_at: string | null; created_at: string }
        Insert: { id?: string; supplier_id?: string | null; supplier_name?: string | null; invoice_number?: string | null; invoice_key?: string | null; purchased_at?: string; received_at?: string | null; status?: string; total?: number; attachment_path?: string | null; created_by?: string | null; confirmed_by?: string | null; confirmed_at?: string | null; created_at?: string }
        Update: { supplier_id?: string | null; supplier_name?: string | null; invoice_number?: string | null; invoice_key?: string | null; purchased_at?: string; status?: string; total?: number; attachment_path?: string | null }
        Relationships: []
      }
      purchase_items: {
        Row: { id: string; purchase_id: string; product_id: string; quantity: number; unit_cost: number; previous_unit_cost: number; update_product_cost: boolean; line_total: number; created_at: string }
        Insert: { id?: string; purchase_id: string; product_id: string; quantity: number; unit_cost: number; previous_unit_cost?: number; update_product_cost?: boolean; created_at?: string }
        Update: { quantity?: number; unit_cost?: number; previous_unit_cost?: number; update_product_cost?: boolean }
        Relationships: []
      }
      store_settings: {
        Row: { id: number; store_name: string; document: string; phone: string; email: string; address: string; city: string; state: string; postal_code: string; delivery_enabled: boolean; updated_at: string }
        Insert: { id?: number; store_name?: string; document?: string; phone?: string; email?: string; address?: string; city?: string; state?: string; postal_code?: string; delivery_enabled?: boolean; updated_at?: string }
        Update: { store_name?: string; document?: string; phone?: string; email?: string; address?: string; city?: string; state?: string; postal_code?: string; updated_at?: string }
        Relationships: []
      }
      stock_movements: {
        Row: {
          id: string
          product_id: string
          movement_type: string
          quantity: number
          reference_id: string | null
          note: string | null
          created_by: string | null
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          movement_type: string
          quantity: number
          reference_id?: string | null
          note?: string | null
          created_by?: string | null
          created_at?: string
        }
        Update: never
        Relationships: []
      }
    }
    Views: {
      product_stock: {
        Row: {
          id: string | null
          sku: string | null
          name: string | null
          sale_price: number | null
          min_stock: number | null
          active: boolean | null
          stock: number | null
          low_stock: boolean | null
        }
        Relationships: []
      }
    }
    Functions: {
      create_sale: {
        Args: { p_items: Json; p_payment_method: string }
        Returns: string
      }
      cancel_sale: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      confirm_purchase: {
        Args: { p_purchase_id: string }
        Returns: string
      }
      register_stock_movement: {
        Args: { p_product_id: string; p_movement_type: string; p_quantity: number; p_note?: string | null }
        Returns: number
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
