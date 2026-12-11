"use client";

import React, { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function AdminRidesPage() {
  const [rides, setRides] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get("/admin/rides")
      .then((res) => setRides(res.data?.data || []))
      .catch((err) => toast.error(getApiErrorMessage(err, "Failed to load rides")))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Platform Rides Monitor</h1>
        <p className="text-xs text-gray-500">Real trips recorded in PostgreSQL</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-gray-500">Loading rides...</div>
        ) : rides.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-500">No rides recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase">
                  <th className="py-3 px-4">Ride ID</th>
                  <th className="py-3 px-4">Participants</th>
                  <th className="py-3 px-4">Route</th>
                  <th className="py-3 px-4">Fare & Commission</th>
                  <th className="py-3 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rides.map((r) => (
                  <tr key={r.id} className="hover:bg-gray-50">
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">
                      {r.id.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-gray-900">
                        R: {r.rider?.name || r.rider?.phone}
                      </div>
                      <div className="text-gray-500">
                        D: {r.driver ? r.driver.name || r.driver.phone : "Unassigned"} (
                        {r.vehicleCategory})
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-gray-700">
                      {r.pickupAddress} → {r.dropoffAddress}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-gray-900">
                        ₹{r.finalFare || r.suggestedFare || 0}
                      </div>
                      <div className="text-[11px] text-emerald-600 font-bold">
                        Fee: ₹{r.platformFee || 0}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge variant={r.status === "TRIP_COMPLETED" ? "success" : "accent"}>
                        {r.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
