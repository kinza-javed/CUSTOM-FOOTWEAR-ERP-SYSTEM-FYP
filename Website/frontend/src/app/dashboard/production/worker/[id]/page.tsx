"use client";

import { useParams } from "next/navigation";

import { ContactDetail } from "@/components/contact-detail";

export default function WorkerPage() {
  const { id } = useParams<{ id: string }>();
  return <ContactDetail id={id} back={{ href: "/dashboard/production", label: "Production" }} />;
}
