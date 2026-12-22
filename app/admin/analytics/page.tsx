"use client";
import AdminGate from "@/components/AdminGate";
import AdminAnalyticsDashboard from "@/components/AdminAnalyticsDashboard";

export default function AdminAnalyticsPage() {
  return (
    <AdminGate>
      <AdminAnalyticsDashboard />
    </AdminGate>
  );
}
