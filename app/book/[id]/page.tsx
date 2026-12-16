"use client";
import { useParams } from "next/navigation";
import BookDetailView from "@/components/BookDetailView";

export default function BookDynamicPage() {
  const params = useParams<{ id: string }>();
  const rawId = params?.id;
  const id = typeof rawId === "string" ? decodeURIComponent(rawId) : null;
  return <BookDetailView id={id} />;
}
