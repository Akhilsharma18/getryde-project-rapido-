"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Radio, MapPin, CheckCircle2, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverRequestsPage() {
  const router = useRouter();
  const [requests, setRequests] = useState<any[]>([]);
  const [availability, setAvailability] = useState("OFFLINE");
  const [hasVehicle, setHasVehicle] = useState(false);
  const [isLoading, setIsLoading] = useState(true);

  const loadRequests = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get("/driver/requests");
      const data = res.data?.data;
      setRequests(data?.requests || []);
      setAvailability(data?.availability || "OFFLINE");
      setHasVehicle(!!data?.hasVehicle);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load ride requests"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadRequests();
    const timer = setInterval(loadRequests, 5000);
    return () => clearInterval(timer);
  }, [loadRequests]);

  const handleAccept = async (rideId: string) => {
    try {
      await apiClient.post(`/rides/${rideId}/accept`);
      toast.success("Ride accepted! Navigating to Active Trip HUD...");
      router.push("/driver/active-ride");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to accept ride"));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Live Ride Requests</h1>
          <p className="text-xs text-gray-500">
            Real ride proposals from passengers matching your vehicle category
          </p>
        </div>
        <Button onClick={loadRequests} variant="outline" size="sm" className="text-xs">
          <RefreshCw className="w-3.5 h-3.5 mr-1" />
          Refresh
        </Button>
      </div>

      {!hasVehicle && (
        <Card className="rounded-2xl border-amber-200 bg-amber-50 p-4 flex items-center justify-between text-xs">
          <span className="font-semibold text-amber-800">
            Register your vehicle before accepting ride requests.
          </span>
          <Link href="/driver/vehicle">
            <Button variant="accent" size="sm" className="font-bold">
              Add Vehicle
            </Button>
          </Link>
        </Card>
      )}

      <div className="space-y-4">
        {isLoading ? (
          <Card className="rounded-3xl p-10 text-center text-xs text-gray-500">
            Checking for incoming requests...
          </Card>
        ) : requests.length === 0 ? (
          <Card className="rounded-3xl border-gray-200 p-12 text-center bg-white space-y-3">
            <Radio className="w-8 h-8 text-gray-400 mx-auto" />
            <h3 className="text-base font-bold text-gray-700">
              No active ride requests right now
            </h3>
            <p className="text-xs text-gray-400">
              Status: {availability}. New passenger requests will appear here automatically.
            </p>
          </Card>
        ) : (
          requests.map((req) => {
            const fare = req.finalFare || req.suggestedFare || 0;
            const payout = req.driverEarning ?? Number((fare * 0.85).toFixed(2));
            return (
              <Card
                key={req.id}
                className="rounded-3xl border-gray-200 p-6 bg-white space-y-4 shadow-sm hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between pb-3 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-gray-500">
                      {req.id.slice(0, 8)}
                    </span>
                    <span className="text-xs font-bold text-black">
                      {req.rider?.name || "Passenger"}
                    </span>
                  </div>
                  <Badge variant="accent">{req.vehicleCategory}</Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-2">
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-emerald-600 mt-0.5" />
                      <div>
                        <span className="text-gray-400">Pickup:</span> {req.pickupAddress}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <MapPin className="w-3.5 h-3.5 text-red-500 mt-0.5" />
                      <div>
                        <span className="text-gray-400">Drop-off:</span> {req.dropoffAddress}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col md:items-end justify-center">
                    <div className="text-xs text-gray-400">Net Payout (After 15% Fee)</div>
                    <div className="text-2xl font-black text-emerald-700">₹{payout}</div>
                    <div className="text-[11px] text-gray-400">Passenger Fare: ₹{fare}</div>
                  </div>
                </div>

                <Button
                  onClick={() => handleAccept(req.id)}
                  variant="accent"
                  size="md"
                  className="w-full font-bold"
                >
                  <CheckCircle2 className="w-4 h-4 mr-2" />
                  Accept Ride (₹{payout} Net)
                </Button>
              </Card>
            );
          })
        )}
      </div>
    </div>
  );
}
