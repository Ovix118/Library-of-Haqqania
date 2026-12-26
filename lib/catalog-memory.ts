import type { Book } from "@/lib/supabase";
import initialBooks from "@/data/catalog-seed.json";

export type SeedBook = {
  id: string;
  title: string;
  author: string | null;
  publisher: string | null;
  subject: string | null;
  language: string | null;
  rack_number: string | null;
  copies_total: number | null;
  copies_available: number | null;
  updated_at: string | null;
};

export type MemoryBook = Book & {
  updated_at?: string | null;
};

export function seedToMemoryBook(item: SeedBook): MemoryBook {
  const ts = item.updated_at ?? "";
  return {
    id: String(item.id),
    title: item.title,
    title_roman: null,
    author: item.author ?? null,
    author_roman: null,
    publisher: item.publisher ?? null,
    subject: item.subject ?? null,
    language: item.language ?? null,
    edition: null,
    year: null,
    volumes: null,
    copies_total: item.copies_total ?? null,
    copies_available: item.copies_available ?? null,
    shelf: item.rack_number ?? null,
    cover_url: null,
    pdf_url: null,
    notes: null,
    created_at: ts,
    updated_at: item.updated_at ?? null,
    serial_no: null,
    series_no: null,
    subject_no: null,
    print_type: null,
    acquisition: null,
    date_added: null,
  };
}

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

// Strictly in-memory (RAM) store hydrated from bundled catalog-seed.json (zero browser disk persistence)
let memoryCatalogBooks: MemoryBook[] = (initialBooks as SeedBook[]).map(seedToMemoryBook);

export function getMemoryCatalogBooks(): MemoryBook[] {
  return memoryCatalogBooks;
}

export function setMemoryCatalogBooks(next: MemoryBook[]): void {
  memoryCatalogBooks = next;
}

export function upsertMemoryBook(book: MemoryBook): void {
  memoryCatalogBooks = mergeMemoryBooks(memoryCatalogBooks, [book]);
}

export function findMemoryCatalogBook(param: string | null | undefined): MemoryBook | null {
  if (!param) return null;
  const target = String(param).trim();
  if (!target) return null;

  const byId = memoryCatalogBooks.find((b) => String(b.id).trim() === target);
  if (byId) return byId;

  // Fallback check against bundled seed directly in case module state was bypassed
  const rawSeedHit = (initialBooks as SeedBook[]).find((item) => String(item.id).trim() === target);
  if (rawSeedHit) {
    const converted = seedToMemoryBook(rawSeedHit);
    upsertMemoryBook(converted);
    return converted;
  }

  return null;
}
