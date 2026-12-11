"use client";

import React, { useState, useEffect } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverHistoryPage() {
  const [trips, setTrips] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiClient
      .get("/driver/history")
      .then((res) => setTrips(res.data?.data || []))
      .catch((err) => toast.error(getApiErrorMessage(err, "Failed to load trip history")))
      .finally(() => setIsLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Trip History</h1>
        <p className="text-xs text-gray-500">
          Your completed and cancelled driver trips
        </p>
      </div>

      <div className="space-y-4">
        {isLoading ? (
          <Card className="rounded-2xl p-10 text-center text-xs text-gray-500">
            Loading trip history...
          </Card>
        ) : trips.length === 0 ? (
          <Card className="rounded-2xl p-12 text-center bg-white space-y-2">
            <h3 className="text-base font-bold text-[#111111]">No trips recorded yet</h3>
            <p className="text-xs text-gray-500">
              Completed journeys will appear here with fare and commission details.
            </p>
          </Card>
        ) : (
          trips.map((trip) => {
            const gross = trip.finalFare || trip.suggestedFare || 0;
            const commission = trip.platformFee ?? 0;
            const net = trip.driverEarning ?? 0;
            const ratingScore = trip.ratings?.[0]?.score;

            return (
              <Card key={trip.id} className="rounded-2xl border-gray-200 p-6 bg-white space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gray-500">
                      {trip.id.slice(0, 8)}
                    </span>
                    <span className="text-xs text-gray-500">
                      • {new Date(trip.createdAt).toLocaleString()}
                    </span>
                    <Badge variant={trip.status === "TRIP_COMPLETED" ? "success" : "danger"}>
                      {trip.status}
                    </Badge>
                  </div>
                  {ratingScore && (
                    <div className="flex items-center gap-1 text-amber-500 font-bold text-xs bg-amber-50 px-2.5 py-1 rounded-lg">
                      <Star className="w-3.5 h-3.5 fill-current" />
                      {ratingScore}.0
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 text-xs">
                  <div>
                    <div className="text-sm font-bold text-gray-900">
                      {trip.pickupAddress} → {trip.dropoffAddress}
                    </div>
                    <div className="text-gray-500">
                      Passenger: {trip.rider?.name || "Passenger"}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-base font-black text-emerald-700">₹{net} Net</div>
                    <div className="text-gray-400">
                      Gross: ₹{gross} (Fee: -₹{commission})
                    </div>
                  </div>
                </div>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
