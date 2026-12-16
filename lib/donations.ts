export type DonationStatus = "pending" | "contacted" | "received" | "catalogued";

export type DeliveryMethod = "drop_off" | "courier" | "pickup";

export type BookDonation = {
  id: string;
  created_at: string;
  donor_name: string;
  donor_phone: string;
  donor_email: string | null;
  city_address: string | null;
  book_title: string;
  author: string | null;
  subject: string | null;
  volumes: number | null;
  book_type: string | null;
  delivery_method: string | null;
  notes: string | null;
  status: DonationStatus;
};

export const DONATION_STATUSES: DonationStatus[] = [
  "pending",
  "contacted",
  "received",
  "catalogued",
];

export const DELIVERY_METHODS: DeliveryMethod[] = [
  "drop_off",
  "courier",
  "pickup",
];
