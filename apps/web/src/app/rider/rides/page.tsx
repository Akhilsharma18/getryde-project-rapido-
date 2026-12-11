"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star, Search, Calendar, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function RiderRidesPage() {
  const [filter, setFilter] = useState<"ALL" | "TRIP_COMPLETED" | "CANCELLED">("ALL");
  const [searchTerm, setSearchTerm] = useState("");
  const [rides, setRides] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadRides = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get("/rider/rides", {
        params: {
          status: filter,
          search: searchTerm || undefined,
        },
      });
      setRides(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load ride history"));
    } finally {
      setIsLoading(false);
    }
  }, [filter, searchTerm]);

  useEffect(() => {
    loadRides();
  }, [loadRides]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">My Rides</h1>
          <p className="text-xs text-gray-500">Your personal ride bookings and trip history</p>
        </div>

        <div className="flex items-center gap-2 p-1 bg-white rounded-xl border border-gray-200">
          {(
            [
              { id: "ALL", label: "All Trips" },
              { id: "TRIP_COMPLETED", label: "Completed" },
              { id: "CANCELLED", label: "Cancelled" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${
                filter === tab.id ? "bg-[#111111] text-white" : "text-gray-600 hover:text-black"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-3.5" />
        <input
          type="text"
          placeholder="Search by pickup, drop-off, or driver..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm focus:border-black outline-none"
        />
      </div>

      <div className="space-y-4">
        {isLoading ? (
          <Card className="rounded-2xl p-10 text-center text-sm text-gray-500">
            Loading your ride history...
          </Card>
        ) : rides.length === 0 ? (
          <Card className="rounded-2xl p-12 text-center space-y-3 bg-white">
            <h3 className="text-base font-bold text-[#111111]">No rides found</h3>
            <p className="text-xs text-gray-500">
              You have no recorded rides matching this filter yet.
            </p>
            <Link href="/rider/book-ride">
              <Button variant="accent" size="sm" className="font-bold mt-2">
                Book a Ride
                <ArrowRight className="w-3.5 h-3.5 ml-1" />
              </Button>
            </Link>
          </Card>
        ) : (
          rides.map((ride) => {
            const fare = ride.finalFare || ride.suggestedFare || 0;
            const userRating = ride.ratings?.[0]?.score;
            return (
              <Card
                key={ride.id}
                className="rounded-2xl border-gray-200 p-6 space-y-4 hover:shadow-md transition-shadow"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-mono text-xs font-bold text-gray-500">
                      {ride.id.slice(0, 8)}
                    </span>
                    <span className="text-xs text-gray-400">•</span>
                    <span className="text-xs text-gray-600 flex items-center gap-1">
                      <Calendar className="w-3 h-3" />
                      {new Date(ride.createdAt).toLocaleString()}
                    </span>
                    <Badge
                      variant={
                        ride.status === "TRIP_COMPLETED"
                          ? "success"
                          : ride.status === "CANCELLED"
                          ? "danger"
                          : "accent"
                      }
                    >
                      {ride.status}
                    </Badge>
                  </div>
                  <div className="text-lg font-black text-[#111111]">₹{fare}</div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2 text-xs">
                    <div className="flex items-start gap-2">
                      <span className="w-2 h-2 rounded-full bg-emerald-500 mt-1 flex-shrink-0" />
                      <div>
                        <span className="text-gray-400">Pickup:</span> {ride.pickupAddress}
                      </div>
                    </div>
                    <div className="flex items-start gap-2">
                      <span className="w-2 h-2 rounded-full bg-red-500 mt-1 flex-shrink-0" />
                      <div>
                        <span className="text-gray-400">Drop-off:</span> {ride.dropoffAddress}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-col sm:items-end justify-between gap-3 text-xs">
                    <div className="text-gray-500">
                      Vehicle: <strong className="text-black">{ride.vehicleCategory}</strong> • Driver:{" "}
                      <strong className="text-black">
                        {ride.driver?.name || "Unassigned"}
                      </strong>
                    </div>

                    <div className="flex items-center gap-2">
                      {userRating && (
                        <div className="flex items-center gap-1 text-amber-500 font-bold bg-amber-50 px-2 py-1 rounded-lg">
                          <Star className="w-3.5 h-3.5 fill-current" />
                          {userRating}.0
                        </div>
                      )}
                      {["REQUESTED", "OFFER_PENDING", "DRIVER_ASSIGNED", "DRIVER_ARRIVING", "DRIVER_ARRIVED", "TRIP_STARTED"].includes(
                        ride.status
                      ) && (
                        <Link href={`/rider/book-ride?rideId=${ride.id}`}>
                          <Button variant="accent" size="sm" className="text-xs font-bold">
                            Track Ride
                          </Button>
                        </Link>
                      )}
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
