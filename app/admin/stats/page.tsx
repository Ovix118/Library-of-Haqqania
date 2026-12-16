"use client";
import AdminGate from "@/components/AdminGate";
import AppAnalyticsCard from "@/components/AppAnalyticsCard";

export default function AdminStatsPage() {
  return (
    <AdminGate>
      <AppAnalyticsCard />
    </AdminGate>
  );
}
