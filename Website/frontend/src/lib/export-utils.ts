/**
 * Authenticated file downloads (CSV, Excel, PDF). Files are fetched with the
 * JWT and saved through a temporary object URL, so tokens never appear in URLs.
 */
import api from "@/lib/api";

function filenameFrom(disposition: string | undefined, fallback: string): string {
  const match = disposition?.match(/filename="?([^";]+)"?/i);
  return match?.[1] ?? fallback;
}

export async function downloadFile(path: string, fallbackName: string, params?: Record<string, string>) {
  const response = await api.get(path, { params, responseType: "blob" });
  const name = filenameFrom(response.headers["content-disposition"] as string | undefined, fallbackName);
  const url = URL.createObjectURL(response.data as Blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const exportTable = (kind: "products" | "orders" | "contacts" | "expenses" | "production",
                            format: "csv" | "xlsx", params: Record<string, string> = {}) =>
  downloadFile(`/reports/export/${kind}/`, `${kind}.${format}`, { ...params, format });

export const downloadPdf = (path: string, name: string, params?: Record<string, string>) =>
  downloadFile(`/reports/pdf/${path}`, name, params);
