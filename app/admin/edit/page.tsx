"use client";
import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AdminGate from "@/components/AdminGate";
import BookEditForm from "@/components/BookEditForm";

function Editor() {
  const searchParams = useSearchParams();
  const id = searchParams.get("id");
  const router = useRouter();

  return (
    <BookEditForm
      bookId={id}
      preFill={{
        title: searchParams.get("title"),
        author: searchParams.get("author"),
        subject: searchParams.get("subject"),
        volumes: searchParams.get("volumes"),
        print_type: searchParams.get("print_type"),
      }}
      onSaved={() => router.push("/admin/")}
      onCancel={() => router.push("/admin/")}
    />
  );
}

export default function Page() {
  return (
    <AdminGate>
      <Suspense>
        <Editor />
      </Suspense>
    </AdminGate>
  );
}
