"use client";

import { useParams } from "next/navigation";

import { ContactDetail } from "@/components/contact-detail";

export default function ContactPage() {
  const { id } = useParams<{ id: string }>();
  return <ContactDetail id={id} back={{ href: "/dashboard/records", label: "Directory" }} />;
}
