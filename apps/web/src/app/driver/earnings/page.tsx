"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Wallet, Building } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverEarningsPage() {
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadEarnings = useCallback(async () => {
    try {
      const res = await apiClient.get("/driver/earnings");
      setData(res.data?.data || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load earnings"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadEarnings();
  }, [loadEarnings]);

  const handleInstantPayout = async () => {
    try {
      await apiClient.post("/driver/payouts", { accountLabel: "Registered UPI / Bank" });
      toast.success("Payout initiated for your available earnings!");
      loadEarnings();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "No earnings available for payout"));
    }
  };

  const summary = data?.summary || {
    availableForSettlement: 0,
    grossTotal: 0,
    platformFeeTotal: 0,
    netTotal: 0,
    tripsCount: 0,
  };
  const weeklySeries = data?.weeklySeries || [];
  const payouts = data?.payouts || [];

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Earnings Transparency</h1>
          <p className="text-xs text-gray-500">
            Your real trip earnings, platform fee deductions, and payouts
          </p>
        </div>

        <Button
          onClick={handleInstantPayout}
          variant="accent"
          size="md"
          className="font-bold"
          disabled={summary.availableForSettlement <= 0}
        >
          <Wallet className="w-4 h-4 mr-2" />
          Request Instant Payout
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-2">
          <div className="text-xs font-bold text-gray-500 uppercase">Available for Settlement</div>
          <div className="text-3xl font-black text-[#111111]">
            ₹{summary.availableForSettlement.toFixed(2)}
          </div>
          <div className="text-xs text-emerald-600 font-semibold">
            {summary.availableForSettlement > 0
              ? "Ready for payout"
              : "Complete trips to earn"}
          </div>
        </Card>

        <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-2">
          <div className="text-xs font-bold text-gray-500 uppercase">Gross Passenger Fares</div>
          <div className="text-3xl font-black text-[#111111]">
            ₹{summary.grossTotal.toFixed(2)}
          </div>
          <div className="text-xs text-gray-500">
            Across {summary.tripsCount} completed trip(s)
          </div>
        </Card>

        <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-2">
          <div className="text-xs font-bold text-gray-500 uppercase">Platform Fee (15%)</div>
          <div className="text-3xl font-black text-gray-700">
            ₹{summary.platformFeeTotal.toFixed(2)}
          </div>
          <div className="text-xs text-gray-500">Net credited: ₹{summary.netTotal.toFixed(2)}</div>
        </Card>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 bg-white space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-lg font-bold text-[#111111]">Weekly Net Payout Trends</h3>
            <p className="text-xs text-gray-500">Last 7 days net earnings</p>
          </div>
          <Badge variant="accent">7-Day Chart</Badge>
        </div>

        <div className="h-72 w-full">
          {isLoading ? (
            <div className="h-full flex items-center justify-center text-xs text-gray-400">
              Loading chart...
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklySeries}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F0F0F0" />
                <XAxis dataKey="day" stroke="#888888" fontSize={12} tickLine={false} />
                <YAxis
                  stroke="#888888"
                  fontSize={12}
                  tickLine={false}
                  tickFormatter={(val) => `₹${val}`}
                />
                <Tooltip
                  formatter={(value: any) => [`₹${value}`, "Net Payout"]}
                  contentStyle={{ borderRadius: "12px", border: "1px solid #E5E7EB" }}
                />
                <Bar dataKey="net" fill="#111111" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </Card>

      <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 bg-white space-y-4">
        <div className="pb-3 border-b border-gray-100">
          <h3 className="text-base font-bold text-[#111111]">Payout Settlements</h3>
        </div>

        {payouts.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-500 bg-[#F5F6F7] rounded-2xl">
            No payouts settled yet.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 text-xs">
            {payouts.map((po: any) => (
              <div key={po.id} className="py-4 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F5F6F7] flex items-center justify-center font-bold">
                    <Building className="w-5 h-5 text-gray-700" />
                  </div>
                  <div>
                    <div className="font-bold text-sm text-[#111111]">₹{po.amount.toFixed(2)}</div>
                    <div className="text-gray-500">
                      {po.id.slice(0, 8)} • {new Date(po.settledAt).toLocaleDateString()} •{" "}
                      {po.accountLabel}
                    </div>
                  </div>
                </div>
                <Badge variant="success">{po.status}</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
