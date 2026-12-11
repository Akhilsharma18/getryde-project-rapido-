"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, Car, Navigation, DollarSign, ArrowRight, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function AdminDashboardPage() {
  const [data, setData] = useState<any>(null);

  const loadStats = useCallback(async () => {
    try {
      const res = await apiClient.get("/admin/stats");
      setData(res.data?.data || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load platform stats"));
    }
  }, []);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

  const handleApproveDriver = async (id: string) => {
    try {
      await apiClient.post(`/admin/drivers/${id}/approve`);
      toast.success("Driver approved successfully");
      loadStats();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Approval failed"));
    }
  };

  const handleRejectDriver = async (id: string) => {
    try {
      await apiClient.post(`/admin/drivers/${id}/reject`);
      toast.info("Driver application rejected");
      loadStats();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Rejection failed"));
    }
  };

  const stats = data?.stats || {
    totalRiders: 0,
    totalDrivers: 0,
    verifiedDrivers: 0,
    pendingDrivers: 0,
    totalRides: 0,
    activeRides: 0,
    grossRevenue: 0,
    platformCommissionTaken: 0,
  };
  const pendingDrivers = data?.pendingDriverProfiles || [];

  const metrics = [
    {
      label: "Total Riders",
      value: String(stats.totalRiders),
      delta: "Registered accounts",
      icon: Users,
    },
    {
      label: "Registered Drivers",
      value: String(stats.totalDrivers),
      delta: `${stats.verifiedDrivers} approved`,
      icon: Car,
    },
    {
      label: "Active Live Trips",
      value: String(stats.activeRides),
      delta: `${stats.totalRides} total recorded`,
      icon: Navigation,
    },
    {
      label: "Gross Completed Fares",
      value: `₹${stats.grossRevenue}`,
      delta: `Platform fee: ₹${stats.platformCommissionTaken}`,
      icon: DollarSign,
    },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">
            Platform Command Center
          </h1>
          <p className="text-xs text-gray-500">
            Live database metrics, driver approvals, and operational controls
          </p>
        </div>
        <Badge variant="accent">Database Connected</Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics.map((m, idx) => {
          const Icon = m.icon;
          return (
            <Card key={idx} className="rounded-3xl border-gray-200 p-6 bg-white space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-500 uppercase">{m.label}</span>
                <Icon className="w-4 h-4 text-gray-700" />
              </div>
              <div className="text-3xl font-black text-[#111111]">{m.value}</div>
              <div className="text-xs text-emerald-600 font-semibold">{m.delta}</div>
            </Card>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-4">
          <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <div>
                <h3 className="text-base font-bold text-[#111111]">
                  Pending Driver KYC Verifications
                </h3>
                <p className="text-xs text-gray-500">
                  Review real driver applications before activation
                </p>
              </div>
              <Link href="/admin/drivers">
                <Button variant="ghost" size="sm" className="text-xs">
                  View All
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Button>
              </Link>
            </div>

            {pendingDrivers.length === 0 ? (
              <div className="py-8 text-center text-xs text-gray-500 bg-[#F5F6F7] rounded-2xl">
                No pending driver applications right now.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 space-y-3">
                {pendingDrivers.map((d: any) => (
                  <div
                    key={d.id}
                    className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div>
                      <div className="font-bold text-sm text-[#111111]">
                        {d.user?.name || d.user?.phone}
                      </div>
                      <div className="text-gray-500">
                        {d.user?.phone} •{" "}
                        {d.vehicles?.[0]
                          ? `${d.vehicles[0].category} (${d.vehicles[0].plateNumber})`
                          : "No vehicle yet"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        onClick={() => handleApproveDriver(d.id)}
                        variant="accent"
                        size="sm"
                        className="font-bold text-xs"
                      >
                        Approve
                      </Button>
                      <Button
                        onClick={() => handleRejectDriver(d.id)}
                        variant="outline"
                        size="sm"
                        className="text-xs text-red-600 hover:bg-red-50"
                      >
                        Reject
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
            <h3 className="text-base font-bold text-[#111111] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-600" />
              System Status
            </h3>

            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F6F7]">
                <span className="font-semibold text-gray-700">PostgreSQL Database</span>
                <Badge variant="success">Connected</Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F6F7]">
                <span className="font-semibold text-gray-700">JWT Authorization</span>
                <Badge variant="success">Enforced</Badge>
              </div>
              <div className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F6F7]">
                <span className="font-semibold text-gray-700">Role Isolation</span>
                <Badge variant="accent">Active</Badge>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
