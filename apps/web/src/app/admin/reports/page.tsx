"use client";

import React, { useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { apiClient } from "@/services/api-client";

export default function AdminReportsPage() {
  const [stats, setStats] = useState<any>(null);

  useEffect(() => {
    apiClient
      .get("/admin/stats")
      .then((res) => setStats(res.data?.data?.stats || null))
      .catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">
          Platform Analytics & Reports
        </h1>
        <p className="text-xs text-gray-500">Live platform summary directly from PostgreSQL</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-gray-100">
          <h3 className="text-base font-bold text-[#111111]">Live Operational Summary</h3>
          <Badge variant="accent">Real-Time DB</Badge>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
          <div className="p-4 rounded-2xl bg-[#F5F6F7]">
            <div className="text-gray-500">Total Riders</div>
            <div className="text-2xl font-black text-[#111111] mt-1">
              {stats?.totalRiders ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[#F5F6F7]">
            <div className="text-gray-500">Total Drivers</div>
            <div className="text-2xl font-black text-[#111111] mt-1">
              {stats?.totalDrivers ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[#F5F6F7]">
            <div className="text-gray-500">Total Rides</div>
            <div className="text-2xl font-black text-[#111111] mt-1">
              {stats?.totalRides ?? 0}
            </div>
          </div>
          <div className="p-4 rounded-2xl bg-[#F5F6F7]">
            <div className="text-gray-500">Gross Revenue</div>
            <div className="text-2xl font-black text-emerald-700 mt-1">
              ₹{stats?.grossRevenue ?? 0}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
