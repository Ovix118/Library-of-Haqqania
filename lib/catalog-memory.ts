import type { Book } from "@/lib/supabase";

export type MemoryBook = Book & {
  updated_at?: string | null;
};

export const CATALOG_BOOK_UPDATED_EVENT = "haqqania-catalog-book-updated";

export function mergeMemoryBooks(existing: MemoryBook[], incoming: MemoryBook[]): MemoryBook[] {
  if (incoming.length === 0) return existing;
  const map = new Map<string, MemoryBook>();
  for (const b of existing) {
    map.set(String(b.id), b);
  }
  for (const b of incoming) {
    const key = String(b.id);
    const prev = map.get(key);
    map.set(key, {
      ...prev,
      ...b,
      id: key,
      updated_at: b.updated_at ?? b.created_at ?? prev?.updated_at ?? null,
    });
  }
  return Array.from(map.values());
}

// Strictly in-memory session cache of live Supabase rows (zero mock/seed data, zero localStorage)
let memoryCatalogBooks: MemoryBook[] = [];

export function getMemoryCatalogBooks(): MemoryBook[] {
  return memoryCatalogBooks;
}

export function setMemoryCatalogBooks(next: MemoryBook[]): void {
  memoryCatalogBooks = next;
}

export function upsertMemoryBook(book: MemoryBook, options?: { prependIfNew?: boolean }): void {
  const key = String(book.id);
  const exists = memoryCatalogBooks.some((b) => String(b.id) === key);
  if (!exists && options?.prependIfNew) {
    memoryCatalogBooks = [
      {
        ...book,
        id: key,
        updated_at: book.updated_at ?? book.created_at ?? null,
      },
      ...memoryCatalogBooks,
    ];
  } else {
    memoryCatalogBooks = mergeMemoryBooks(memoryCatalogBooks, [book]);
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent<MemoryBook>(CATALOG_BOOK_UPDATED_EVENT, {
        detail: { ...book, id: key },
      })
    );
  }
}

export function findMemoryCatalogBook(param: string | null | undefined): MemoryBook | null {
  if (!param) return null;
  const target = String(param).trim();
  if (!target) return null;
  return memoryCatalogBooks.find((b) => String(b.id).trim() === target) ?? null;
}
