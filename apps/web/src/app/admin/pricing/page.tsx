"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Save, Percent } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function AdminPricingPage() {
  const [pricingRules, setPricingRules] = useState<
    Record<"BIKE" | "AUTO" | "CAR", { baseFare: number; perKmRate: number; minimumFare: number }>
  >({
    BIKE: { baseFare: 30, perKmRate: 9, minimumFare: 40 },
    AUTO: { baseFare: 40, perKmRate: 15, minimumFare: 60 },
    CAR: { baseFare: 80, perKmRate: 22, minimumFare: 120 },
  });
  const [platformCommission, setPlatformCommission] = useState(15);

  const loadPricing = useCallback(async () => {
    try {
      const res = await apiClient.get("/admin/pricing");
      const rules = res.data?.data?.rules || [];
      const next: any = { ...pricingRules };
      for (const r of rules) {
        if (next[r.vehicleCategory]) {
          next[r.vehicleCategory] = {
            baseFare: r.baseFare,
            perKmRate: r.perKmRate,
            minimumFare: r.minimumFare,
          };
        }
      }
      setPricingRules(next);
      if (res.data?.data?.commissionPercentage !== undefined) {
        setPlatformCommission(res.data.data.commissionPercentage);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load pricing rules"));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadPricing();
  }, [loadPricing]);

  const handleUpdate = (cat: "BIKE" | "AUTO" | "CAR", field: string, value: number) => {
    setPricingRules({
      ...pricingRules,
      [cat]: {
        ...pricingRules[cat],
        [field]: value,
      },
    });
  };

  const handleSaveAll = async () => {
    try {
      await Promise.all(
        (["BIKE", "AUTO", "CAR"] as const).map((cat) =>
          apiClient.post("/admin/pricing", {
            category: cat,
            baseFare: pricingRules[cat].baseFare,
            perKmRate: pricingRules[cat].perKmRate,
            minimumFare: pricingRules[cat].minimumFare,
          })
        )
      );
      toast.success("Platform pricing rules saved to database!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save pricing rules"));
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">
            Pricing & Rules Configuration
          </h1>
          <p className="text-xs text-gray-500">
            Configure base fares and per-kilometer rates stored in PostgreSQL
          </p>
        </div>
        <Button onClick={handleSaveAll} variant="accent" size="md" className="font-bold">
          <Save className="w-4 h-4 mr-2" />
          Save Changes
        </Button>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        <h3 className="text-base font-bold text-[#111111] flex items-center gap-2">
          <Percent className="w-5 h-5 text-[#B9F227] bg-black p-0.5 rounded-md" />
          Platform Commission
        </h3>
        <div className="text-sm font-bold text-gray-700">{platformCommission}% Flat Rate</div>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {(["BIKE", "AUTO", "CAR"] as const).map((cat) => (
          <Card key={cat} className="rounded-3xl border-gray-200 p-6 bg-white space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-gray-100">
              <h3 className="font-black text-lg text-[#111111]">{cat} Category</h3>
              <Badge variant="accent">Active</Badge>
            </div>

            <div className="space-y-3">
              <Input
                label="Base Booking Fare (₹)"
                type="number"
                value={pricingRules[cat].baseFare}
                onChange={(e) => handleUpdate(cat, "baseFare", Number(e.target.value))}
              />
              <Input
                label="Per Kilometer Rate (₹/km)"
                type="number"
                value={pricingRules[cat].perKmRate}
                onChange={(e) => handleUpdate(cat, "perKmRate", Number(e.target.value))}
              />
              <Input
                label="Minimum Trip Fare (₹)"
                type="number"
                value={pricingRules[cat].minimumFare}
                onChange={(e) => handleUpdate(cat, "minimumFare", Number(e.target.value))}
              />
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
