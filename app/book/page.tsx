"use client";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import BookDetailView from "@/components/BookDetailView";

function BookQueryPage() {
  const id = useSearchParams().get("id");
  return <BookDetailView id={id} />;
}

export default function Page() {
  return <Suspense><BookQueryPage /></Suspense>;
}
