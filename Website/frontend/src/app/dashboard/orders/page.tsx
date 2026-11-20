import { redirect } from "next/navigation";

/** Orders and sales invoices are the same thing; the module lives under /dashboard/sales. */
export default function OrdersRedirect() {
  redirect("/dashboard/sales");
}
