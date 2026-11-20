/**
 * API shapes used by the mobile app. They mirror the web app's
 * Website/frontend/src/lib/api-contracts.ts (the source of truth).
 */
export type Currency = "PKR" | "SAR";
export type ContactType = "BUYER" | "WORKER" | "SALESMAN" | "SUPPLIER" | "EXT_SELLER";

export interface Paginated<T> { count: number; next: string | null; previous: string | null; results: T[] }

export interface User {
  id: string; email: string; first_name: string; last_name: string; full_name: string;
  role: "OWNER" | "ADMIN" | "WORKER" | "SALESMAN" | "BUYER"; role_display: string;
}

export interface DashboardStats {
  inventory: { total_products: number; stock_pk: number; stock_transit: number; stock_ksa: number; total_stock: number;
    low_stock_count: number; low_stock_items: { id: string; name: string; stock: number; threshold: number }[]; shipments_in_transit: number };
  sales: { total_billed: number; total_received: number; outstanding: number; last_30_days_billed: number;
    last_30_days_invoices: number; overdue_invoices: number };
  profit_last_30_days: { rate_configured: boolean; revenue_pkr: number | null; total_costs_pkr: number | null; net_profit_pkr: number | null };
  recent_activity: { type: string; title: string; detail: string; amount: number; currency: string; time: string }[];
}

export interface Variant {
  id: string; product?: string; product_name?: string; size: string; color: string; shoe_model: string; sku: string;
  stock_pk: number; stock_transit: number; stock_ksa: number; stock_quantity: number; effective_price: number;
}

export interface Product {
  id: string; name: string; category_name: string; sku_prefix: string; wholesale_price: number; total_cost: number;
  profit_per_dozen_pkr: number | null; stock_pk: number; stock_transit: number; stock_ksa: number; total_stock: number;
  is_low_stock: boolean; upper_pool_dozens: number; min_stock_threshold: number; variants: Variant[];
}

export interface Order {
  id: string; order_number: string; buyer: string | null; buyer_name: string; status: string; payment_status: string;
  total_amount: number; amount_paid: number; balance_due: number; currency: Currency; total_quantity: number;
  smart_skip_applied: boolean; order_date: string; due_date: string | null; is_overdue: boolean;
}

export interface OrderDetail extends Order {
  subtotal: number; discount_amount: number; shipping_charge: number; notes: string;
  items: { id: number; product_name: string; variant_sku: string; size: string; color: string; quantity: number;
    unit_price: number; line_total: number; allocations: { location: string; quantity: number; batch_number: string | null }[] }[];
  payments: { id: string; amount: number; payment_method: string; payment_date: string; reference_number: string }[];
}

export interface AllocationPreview {
  variant_id: string; sku: string; requested: number; from_ksa: number; from_transit: number; from_pk: number; shortfall: number; smart_skip: boolean;
}

export interface Contact {
  id: string; contact_type: ContactType; contact_type_display: string; full_name: string; initials: string;
  phone_primary: string; city: string; company_name: string; avatar_color: string; worker_role: string; worker_is_active: boolean;
  buyer_credit_limit: number; ledger: { currency: Currency; charged: number; paid: number; balance: number };
}

export interface Statement {
  currency: Currency; opening_balance: number; closing_balance: number;
  entries: { date: string; type: string; description: string; reference: string; charge: number; payment: number; balance: number }[];
}

export interface Operation {
  id: string; name: string; default_rate_per_dozen: number; is_upper_creator: boolean; is_upper_consumer: boolean; is_final_step: boolean;
}

export interface ProductionLog {
  id: number; worker: string; worker_name: string; product_name: string; size: string; color: string; operation_name: string;
  quantity_dozens: number; rate_per_dozen: number; total_earned: number; date: string;
}

export interface ProfitLoss {
  rate_configured: boolean; revenue_sar: number; revenue_pkr: number | null; total_costs_pkr: number | null;
  net_profit_pkr: number | null; net_margin_percent: number | null; dozens_sold: number; orders_count: number;
  costs: { key: string; label: string; amount: number; currency: Currency; amount_pkr: number | null }[];
}
