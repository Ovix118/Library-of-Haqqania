"use client";
import { useParams } from "next/navigation";
import BookDetailView from "@/components/BookDetailView";

export default function BookDynamicPage() {
  const params = useParams<{ id: string | string[] }>();
  const rawParam = Array.isArray(params?.id) ? params.id[0] : params?.id;
  let id: string | null = null;
  if (typeof rawParam === "string" && rawParam.trim()) {
    try {
      id = decodeURIComponent(rawParam).trim() || null;
    } catch {
      id = rawParam.trim() || null;
    }
  }
  return <BookDetailView id={id} />;
}
