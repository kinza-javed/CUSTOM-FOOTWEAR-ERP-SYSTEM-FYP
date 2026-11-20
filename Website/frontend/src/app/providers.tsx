"use client";

import { SWRConfig } from "swr";
import { ToastProvider } from "@/components/toast";
import { swrConfig } from "@/lib/hooks";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SWRConfig value={swrConfig}>
      <ToastProvider>
        {children}
      </ToastProvider>
    </SWRConfig>
  );
}
