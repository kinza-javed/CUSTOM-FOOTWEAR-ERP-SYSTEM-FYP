/**
 * TypeScript shapes of the Django REST API (the serializers in backend/apps).
 * Monetary values arrive as JSON numbers. Quantities are in dozens.
 */

export type Role = "OWNER" | "ADMIN" | "WORKER" | "SALESMAN" | "BUYER";
export type Currency = "PKR" | "SAR";
export type ContactType = "BUYER" | "WORKER" | "SALESMAN" | "SUPPLIER" | "EXT_SELLER";
export type StockLocation = "PK" | "TRANSIT" | "KSA";
export type PaymentMethod = "CASH" | "BANK" | "JAZZCASH" | "EASYPAISA" | "CHEQUE" | "OTHER";
export type OrderStatus =
  | "DRAFT" | "PENDING" | "CONFIRMED" | "PROCESSING" | "SHIPPED" | "DELIVERED" | "CANCELLED" | "RETURNED";
export type PaymentStatus = "UNPAID" | "PARTIAL" | "PAID" | "OVERDUE";

export interface Paginated<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

/* ── Accounts ─────────────────────────────────────────── */
export interface User {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  full_name: string;
  role: Role;
  role_display: string;
  phone?: string;
  avatar?: string | null;
  is_active?: boolean;
  date_joined?: string;
  last_login?: string | null;
}

export interface LoginResponse {
  access: string;
  refresh: string;
  user: User;
}

/* ── Core ─────────────────────────────────────────────── */
export interface Company {
  id: string;
  name: string;
  tagline: string;
  logo: string | null;
  owner_name: string;
  email: string;
  phone: string;
  address_pakistan: string;
  address_saudi: string;
  currency_primary: string;
  currency_secondary: string;
  tax_id: string;
  sar_to_pkr_rate: number | null;
  default_shipment_cost_per_dozen_sar: number;
  default_credit_days: number;
  updated_at: string;
}

export interface AuditLogEntry {
  id: number;
  timestamp: string;
  user_email: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "LOGOUT";
  model_name: string;
  object_id: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
}

export interface ActivityItem {
  type: "invoice" | "production" | "stock";
  title: string;
  detail: string;
  amount: number;
  currency: string;
  time: string;
  link: string;
}

export interface DashboardStats {
  inventory: {
    total_products: number;
    total_variants: number;
    stock_pk: number;
    stock_transit: number;
    stock_ksa: number;
    total_stock: number;
    low_stock_count: number;
    low_stock_items: { id: string; name: string; stock: number; threshold: number }[];
    shipments_in_transit: number;
  };
  sales: {
    currency: "SAR";
    total_billed: number;
    total_received: number;
    outstanding: number;
    last_30_days_billed: number;
    last_30_days_invoices: number;
    overdue_invoices: number;
  };
  profit_last_30_days: {
    rate_configured: boolean;
    revenue_pkr: number | null;
    total_costs_pkr: number | null;
    net_profit_pkr: number | null;
  };
  recent_activity: ActivityItem[];
}

/* ── Inventory ────────────────────────────────────────── */
export interface Category {
  id: string;
  name: string;
  description: string;
  icon: string;
  display_order: number;
  product_count: number;
  is_active: boolean;
  created_at: string;
}

export interface Variant {
  id: string;
  product?: string;
  product_name?: string;
  size: string;
  color: string;
  color_hex: string;
  shoe_model: string;
  sku: string;
  barcode?: string;
  stock_pk: number;
  stock_transit: number;
  stock_ksa: number;
  stock_quantity: number;
  price_override: number | null;
  effective_price: number;
  is_active: boolean;
}

export interface Product {
  id: string;
  name: string;
  sku_prefix: string;
  category: string;
  category_name: string;
  description: string;
  image: string | null;
  base_material_cost: number;
  labor_cost: number;
  shipping_cost: number;
  overhead_cost: number;
  total_cost: number;
  wholesale_price: number;
  profit_per_dozen_pkr: number | null;
  profit_margin_percent: number | null;
  min_stock_threshold: number;
  total_stock: number;
  stock_pk: number;
  stock_transit: number;
  stock_ksa: number;
  is_low_stock: boolean;
  upper_pool_dozens: number;
  is_active: boolean;
  created_at: string;
  variants: Variant[];
}

export interface NewVariantInput {
  size: string;
  color: string;
  color_hex?: string;
  shoe_model?: string;
}

export interface ProductInput {
  name: string;
  category: string;
  sku_prefix?: string;
  description?: string;
  base_material_cost?: number;
  labor_cost?: number;
  shipping_cost?: number;
  overhead_cost?: number;
  wholesale_price?: number;
  min_stock_threshold?: number;
  new_variants?: NewVariantInput[];
}

export interface Movement {
  id: number;
  variant: string;
  variant_sku: string;
  product_name: string;
  movement_type: string;
  movement_type_display: string;
  location: StockLocation;
  quantity: number;
  stock_before: number;
  stock_after: number;
  reference_type: string;
  reference_id: string;
  notes: string;
  created_by_name: string | null;
  created_at: string;
}

export interface RawMaterial {
  id: string;
  name: string;
  unit: string;
  unit_cost: number;
  current_stock: number;
  min_stock_threshold: number;
  supplier_name: string;
  supplier_contact: string;
  is_low_stock: boolean;
  is_active: boolean;
  created_at: string;
}

export interface ShipmentItem {
  id: number;
  variant: string;
  sku: string;
  product_id: string;
  product_name: string;
  size: string;
  color: string;
  quantity_dozens: number;
  quantity_sold_in_transit: number;
  quantity_remaining: number;
}

export interface Shipment {
  id: string;
  batch_number: string;
  status: "IN_TRANSIT" | "ARRIVED";
  shipment_cost_per_dozen_sar: number;
  departure_date: string;
  arrival_date: string | null;
  notes: string;
  total_dozens: number;
  total_cost_sar: number;
  created_by_name: string | null;
  created_at: string;
  items: ShipmentItem[];
}

export interface InventoryStats {
  total_products: number;
  total_variants: number;
  categories: number;
  stock_pk: number;
  stock_transit: number;
  stock_ksa: number;
  total_stock: number;
  low_stock_count: number;
  shipments_in_transit: number;
}

/* ── Sales ────────────────────────────────────────────── */
export interface Allocation {
  location: StockLocation;
  quantity: number;
  batch_number: string | null;
}

export interface OrderItem {
  id: number;
  variant: string;
  product_id: string;
  product_name: string;
  variant_sku: string;
  size: string;
  color: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  allocations: Allocation[];
}

export interface Payment {
  id: string;
  order: string;
  order_number: string;
  buyer_id: string | null;
  buyer_name: string;
  amount: number;
  currency: Currency;
  payment_method: PaymentMethod;
  payment_date: string;
  reference_number: string;
  received_by_name: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  buyer: string | null;
  buyer_name: string;
  buyer_phone: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  subtotal: number;
  discount_amount: number;
  shipping_charge: number;
  total_amount: number;
  amount_paid: number;
  balance_due: number;
  currency: Currency;
  total_quantity: number;
  smart_skip_applied: boolean;
  order_date: string;
  due_date: string | null;
  is_overdue: boolean;
  created_by_name: string;
  created_at: string;
}

export interface OrderDetail extends Order {
  buyer_address: string;
  expected_delivery: string | null;
  delivered_date: string | null;
  notes: string;
  items: OrderItem[];
  status_history: {
    id: number;
    from_status: OrderStatus | "";
    to_status: OrderStatus;
    changed_by_name: string;
    notes: string;
    timestamp: string;
  }[];
  payments: Payment[];
}

export interface InvoiceLineInput {
  variant_id: string;
  quantity: number;
  unit_price?: number | null;
}

export interface InvoiceInput {
  buyer_id: string;
  items: InvoiceLineInput[];
  order_date?: string;
  due_date?: string | null;
  discount_amount?: number;
  shipping_charge?: number;
  upfront_payment?: number;
  payment_method?: PaymentMethod;
  allow_smart_skip?: boolean;
  override_credit_limit?: boolean;
  notes?: string;
  idempotency_key?: string;
}

export interface AllocationPreview {
  variant_id: string;
  sku: string;
  requested: number;
  from_ksa: number;
  from_transit: number;
  from_pk: number;
  shortfall: number;
  smart_skip: boolean;
}

export interface OrderStats {
  total_orders: number;
  active: number;
  confirmed: number;
  processing: number;
  shipped: number;
  delivered: number;
  cancelled: number;
  returned: number;
  currency: "SAR";
  total_billed: number;
  total_paid: number;
  outstanding: number;
  overdue_count: number;
  smart_skip_count: number;
}

/* ── Directory & ledgers ──────────────────────────────── */
export interface LedgerSummary {
  currency: Currency;
  charged: number;
  paid: number;
  balance: number;
}

export interface Contact {
  id: string;
  contact_type: ContactType;
  contact_type_display: string;
  full_name: string;
  initials: string;
  phone_primary: string;
  phone_secondary: string;
  email: string;
  company_name: string;
  address: string;
  city: string;
  country: string;
  avatar_color: string;
  notes: string;
  buyer_credit_limit: number;
  worker_role: string;
  worker_join_date: string | null;
  worker_leave_date: string | null;
  worker_is_active: boolean;
  worker_specialty: string;
  salesman_territory: string;
  salary_sar: number | null;
  salary_day: number | null;
  supplier_material_type: string;
  supplier_payment_terms: string;
  is_active: boolean;
  created_at: string;
  ledger: LedgerSummary;
}

export type ContactInput = Partial<Omit<Contact, "id" | "initials" | "ledger" | "contact_type_display" | "created_at">>;

export interface StatementEntry {
  date: string;
  created_at: string;
  type: string;
  description: string;
  reference: string;
  charge: number;
  payment: number;
  balance: number;
  link: string | null;
}

export interface Statement {
  currency: Currency;
  opening_balance: number;
  total_charges: number;
  total_payments: number;
  closing_balance: number;
  entries: StatementEntry[];
  contact: { id: string; full_name: string; contact_type: ContactType };
}

export interface ContactStats {
  total_contacts: number;
  counts: Record<ContactType, number>;
  active_workers: number;
  receivable_sar: number;
  payable_workers_pkr: number;
  payable_suppliers_pkr: number;
  payable_salesmen_sar: number;
  top_buyers: { id: string; full_name: string; city: string; billed_sar: number; balance_sar: number }[];
}

/* ── Production ───────────────────────────────────────── */
export interface Operation {
  id: string;
  name: string;
  description: string;
  sequence: number;
  default_rate_per_dozen: number;
  is_upper_creator: boolean;
  is_upper_consumer: boolean;
  is_final_step: boolean;
  is_active: boolean;
}

export interface ProductionLog {
  id: number;
  worker: string;
  worker_name: string;
  product_variant: string;
  product_id: string;
  product_name: string;
  sku: string;
  size: string;
  color: string;
  shoe_model: string;
  operation: string;
  operation_name: string;
  quantity_dozens: number;
  rate_per_dozen: number;
  total_earned: number;
  date: string;
  notes: string;
  is_active: boolean;
  void_reason: string;
  recorded_by_name: string | null;
  created_at: string;
}

export interface WorkerPayment {
  id: number;
  worker: string;
  worker_name: string;
  amount: number;
  date: string;
  is_advance: boolean;
  notes: string;
  is_active: boolean;
  void_reason: string;
  recorded_by_name: string | null;
  created_at: string;
}

export interface UpperPool {
  id: string;
  product: string;
  product_name: string;
  available_dozens: number;
  updated_at: string;
}

/* ── Finance ──────────────────────────────────────────── */
export interface Expense {
  id: string;
  title: string;
  category: string;
  category_display: string;
  amount: number;
  currency: Currency;
  expense_date: string;
  vendor_name: string;
  related_contact: string | null;
  related_contact_name: string | null;
  receipt_reference: string;
  notes: string;
  recorded_by_name: string;
  created_at: string;
}

export interface SupplierPurchase {
  id: string;
  supplier: string;
  supplier_name: string;
  purchase_date: string;
  description: string;
  raw_material: string | null;
  raw_material_name: string | null;
  quantity: number | null;
  amount: number;
  invoice_reference: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface SupplierPayment {
  id: string;
  supplier: string;
  supplier_name: string;
  payment_date: string;
  amount: number;
  payment_method: PaymentMethod;
  reference_number: string;
  notes: string;
  is_active: boolean;
  created_at: string;
}

export interface SalesmanEntry {
  id: string;
  salesman: string;
  salesman_name: string;
  entry_type: "SALARY" | "EXPENSE" | "PAYMENT";
  entry_type_display: string;
  entry_date: string;
  amount: number;
  expense_category: string;
  salary_month: string;
  description: string;
  is_active: boolean;
  created_at: string;
}

export interface Loan {
  id: string;
  contact: string | null;
  buyer_name: string;
  buyer_phone: string;
  total_amount: number;
  currency: Currency;
  amount_repaid: number;
  balance_remaining: number;
  status: "ACTIVE" | "PARTIAL" | "SETTLED" | "WRITTEN_OFF";
  lending_date: string;
  due_date: string | null;
  notes: string;
  recorded_by_name: string;
  created_at: string;
}

export interface CostLine {
  key: string;
  label: string;
  amount: number;
  currency: Currency;
  amount_pkr: number | null;
}

export interface ProfitLoss {
  period: string;
  date_from: string | null;
  date_to: string;
  exchange_rate_sar_to_pkr: number | null;
  rate_configured: boolean;
  orders_count: number;
  dozens_sold: number;
  revenue_sar: number;
  revenue_pkr: number | null;
  costs: CostLine[];
  total_costs_pkr: number | null;
  net_profit_pkr: number | null;
  net_margin_percent: number | null;
  expenses_by_category: { category: string; currency: Currency; total: number }[];
  cash: {
    received_from_buyers_sar: number;
    paid_to_workers_pkr: number;
    paid_to_suppliers_pkr: number;
    paid_to_salesmen_sar: number;
  };
}

/* ── Reports & predictions ────────────────────────────── */
export interface MasterRow {
  id: string;
  name: string;
  company: string;
  currency: Currency;
  charged: number;
  paid: number;
  balance: number;
  role?: string;
}

export interface MasterReport {
  exchange_rate_sar_to_pkr: number | null;
  overview: {
    accounts_receivable_sar: number;
    accounts_payable_pkr: number;
    accounts_payable_sar: number;
    net_position_pkr: number | null;
  };
  workers: MasterRow[];
  suppliers: MasterRow[];
  salesmen: MasterRow[];
  buyers: MasterRow[];
}

export interface SalesAnalytics {
  date_from: string | null;
  date_to: string | null;
  totals: { dozens: number; revenue_sar: number; invoices: number };
  best_sellers: { product_id: string; product_name: string; category: string; dozens: number; revenue_sar: number; invoices: number }[];
  by_category: { category: string; dozens: number; revenue_sar: number }[];
  monthly_trend: { month: string; dozens: number; revenue_sar: number }[];
  seasonality: { month: string; dozens: number; revenue_sar: number }[];
  slow_movers: { product_id: string; product_name: string; stock_dz: number; last_sale_date: string | null; days_since_sale: number | null }[];
  top_buyers: { buyer_id: string | null; buyer_name: string; dozens: number; revenue_sar: number; invoices: number; last_purchase: string }[];
}

export interface ProductProfitRow {
  product_id: string;
  product_name: string;
  category: string;
  dozens_sold: number;
  revenue_sar: number;
  revenue_pkr: number | null;
  standard_cost_per_dozen_pkr: number;
  standard_cost_pkr: number;
  profit_pkr: number | null;
  margin_percent: number | null;
}

export interface ProductProfitability {
  exchange_rate_sar_to_pkr: number | null;
  rate_configured: boolean;
  products: ProductProfitRow[];
}

export interface ForecastRow {
  product_id: string;
  product_name: string;
  category: string;
  history: { month: string; dozens: number }[];
  total_sold_dz: number;
  forecast_30_days_dz: number;
  trend: "UP" | "DOWN" | "STABLE";
  trend_percent_per_month: number;
  method: "linear_trend" | "monthly_average" | "no_sales";
  confidence_score: number;
  current_stock_dz: number;
  recommended_restock_dz: number;
  color_breakdown: Record<string, number>;
  model_breakdown: Record<string, number>;
}

export interface Forecast {
  window_months: number;
  window_start: string;
  window_end: string;
  products: ForecastRow[];
}

export interface TrustScore {
  buyer_id: string;
  buyer_name: string;
  score: number | null;
  risk_level: "LOW" | "MEDIUM" | "HIGH" | "NEW";
  total_transactions: number;
  on_time_payment_rate: number | null;
  avg_days_to_pay: number | null;
  overdue_invoices: number;
  outstanding_sar: number;
  credit_limit_sar: number;
}

export interface MarketInsight {
  id: string;
  insight_type: "GOVERNMENT" | "COMPETITOR" | "EVENT" | "SUPPLY_CHAIN";
  type_display: string;
  title: string;
  description: string;
  impact_percentage: number;
  affected_categories: string[];
  date_identified: string;
  source: string;
  created_at: string;
}
