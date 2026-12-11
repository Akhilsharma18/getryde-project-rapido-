"use client";

import React, { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star, ArrowRight, Radio, CheckCircle2, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/auth-store";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverDashboardPage() {
  const router = useRouter();
  const { user } = useAuthStore();
  const [dashboard, setDashboard] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    try {
      const res = await apiClient.get("/driver/dashboard");
      setDashboard(res.data?.data || null);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load driver dashboard"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const handleAcceptRequest = async (rideId: string) => {
    try {
      await apiClient.post(`/rides/${rideId}/accept`);
      toast.success("Ride accepted! Opening Active Trip HUD...");
      router.push("/driver/active-ride");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not accept ride"));
    }
  };

  const profile = dashboard?.profile || {
    availability: "OFFLINE",
    totalRides: 0,
    totalEarnings: 0,
    avgRating: 0,
    ratingsCount: 0,
  };
  const metrics = dashboard?.metrics || {
    todayNetEarnings: 0,
    todayTripsCount: 0,
    weeklyNetEarnings: 0,
    availableForPayout: 0,
    commissionPercent: 15,
  };
  const activeVehicle = dashboard?.activeVehicle;
  const documentsCount = dashboard?.documentsCount ?? 0;
  const incomingRequests = dashboard?.incomingRequests || [];
  const recentTrips = dashboard?.recentTrips || [];

  return (
    <div className="space-y-8">
      {/* Top Welcome Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                profile.availability === "ONLINE" ? "bg-emerald-500 animate-pulse" : "bg-gray-400"
              }`}
            />
            <span className="text-xs font-bold uppercase tracking-wider text-gray-600">
              {profile.availability === "ONLINE" ? "Online Driver Session" : "Currently Offline"}
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111] mt-1">
            {user?.name || "Driver"}{" "}
            {activeVehicle
              ? `(${activeVehicle.category} • ${activeVehicle.plateNumber})`
              : ""}
          </h1>
        </div>

        <Link href="/driver/active-ride">
          <Button variant="accent" size="md" className="font-bold">
            Active Trip HUD
            <ArrowRight className="w-4 h-4 ml-1.5" />
          </Button>
        </Link>
      </div>

      {/* Onboarding Checklist for Fresh Drivers */}
      {!isLoading && (!activeVehicle || documentsCount === 0) && (
        <Card className="rounded-3xl border-2 border-[#B9F227] bg-white p-6 space-y-4">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#111111] mt-0.5" />
            <div>
              <h3 className="text-base font-black text-[#111111]">
                Complete Your Driver Onboarding
              </h3>
              <p className="text-xs text-gray-600 mt-0.5">
                Before going online to accept rides, register your vehicle and upload your KYC
                documents.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <Link
              href="/driver/vehicle"
              className="p-3.5 rounded-2xl bg-[#F5F6F7] hover:bg-gray-200 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-[#111111]">1. Register Vehicle</div>
                <div className="text-gray-500">
                  {activeVehicle ? `${activeVehicle.plateNumber} saved` : "Not registered yet"}
                </div>
              </div>
              <CheckCircle2
                className={`w-4 h-4 ${activeVehicle ? "text-emerald-600" : "text-gray-300"}`}
              />
            </Link>
            <Link
              href="/driver/documents"
              className="p-3.5 rounded-2xl bg-[#F5F6F7] hover:bg-gray-200 flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-[#111111]">2. Submit KYC Documents</div>
                <div className="text-gray-500">
                  {documentsCount > 0 ? `${documentsCount} document(s) uploaded` : "0 uploaded"}
                </div>
              </div>
              <CheckCircle2
                className={`w-4 h-4 ${documentsCount > 0 ? "text-emerald-600" : "text-gray-300"}`}
              />
            </Link>
          </div>
        </Card>
      )}

      {/* Metrics Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl p-5 border-gray-200 bg-white">
          <div className="text-xs font-bold text-gray-500 uppercase">Today&apos;s Net Earnings</div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            ₹{metrics.todayNetEarnings.toFixed(2)}
          </div>
          <div className="text-xs text-gray-500 font-semibold mt-1">
            {metrics.todayTripsCount} Completed Trips
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200 bg-white">
          <div className="text-xs font-bold text-gray-500 uppercase">This Week&apos;s Total</div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            ₹{metrics.weeklyNetEarnings.toFixed(2)}
          </div>
          <div className="text-xs text-gray-500 font-medium mt-1">
            Available: ₹{metrics.availableForPayout.toFixed(2)}
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200 bg-white">
          <div className="text-xs font-bold text-gray-500 uppercase">Driver Rating</div>
          <div className="text-3xl font-black text-amber-500 mt-2 flex items-center gap-1">
            {profile.avgRating > 0 ? profile.avgRating : "New"}{" "}
            <Star className="w-6 h-6 fill-amber-500" />
          </div>
          <div className="text-xs text-gray-500 font-medium mt-1">
            {profile.ratingsCount > 0
              ? `Based on ${profile.ratingsCount} rating(s)`
              : "No ratings yet"}
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200 bg-white">
          <div className="text-xs font-bold text-gray-500 uppercase">Platform Commission</div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            {metrics.commissionPercent}%
          </div>
          <div className="text-xs text-emerald-600 font-semibold mt-1">Guaranteed Flat Rate</div>
        </Card>
      </div>

      {/* Live Incoming Ride Requests */}
      {incomingRequests.length > 0 ? (
        <div className="space-y-4">
          {incomingRequests.map((req: any) => {
            const fare = req.finalFare || req.suggestedFare || 0;
            const fee = req.platformFee ?? Number((fare * 0.15).toFixed(2));
            const net = req.driverEarning ?? Number((fare - fee).toFixed(2));

            return (
              <Card
                key={req.id}
                className="rounded-3xl border-2 border-[#111111] bg-[#111111] text-white p-6 sm:p-8 space-y-6 shadow-2xl"
              >
                <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#B9F227] text-[#111111] flex items-center justify-center font-bold">
                      <Radio className="w-5 h-5 animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-white">Incoming Ride Request</h3>
                      <p className="text-xs text-gray-400">
                        Rider: {req.rider?.name || "Passenger"} • {req.vehicleCategory}
                      </p>
                    </div>
                  </div>
                  <Badge variant="accent">{req.status}</Badge>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className="space-y-3 p-4 rounded-2xl bg-neutral-900 border border-neutral-800">
                    <div className="flex items-start gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 mt-1.5 flex-shrink-0" />
                      <div>
                        <div className="text-[11px] text-gray-400 uppercase font-semibold">Pickup</div>
                        <div className="text-sm font-bold text-gray-100">{req.pickupAddress}</div>
                      </div>
                    </div>

                    <div className="flex items-start gap-3">
                      <div className="w-2.5 h-2.5 rounded-full bg-red-500 mt-1.5 flex-shrink-0" />
                      <div>
                        <div className="text-[11px] text-gray-400 uppercase font-semibold">Drop-off</div>
                        <div className="text-sm font-bold text-gray-100">{req.dropoffAddress}</div>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2 p-4 rounded-2xl bg-neutral-900 border border-neutral-800">
                    <div className="flex justify-between text-xs text-gray-400">
                      <span>Passenger Fare:</span>
                      <span className="font-bold text-white">₹{fare}</span>
                    </div>
                    <div className="flex justify-between text-xs text-gray-400">
                      <span>Platform Commission (15%):</span>
                      <span>- ₹{fee}</span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-neutral-800 text-sm font-bold">
                      <span className="text-[#B9F227]">Your Net Take-Home Payout:</span>
                      <span className="text-2xl text-[#B9F227] font-black">₹{net}</span>
                    </div>
                  </div>
                </div>

                <Button
                  onClick={() => handleAcceptRequest(req.id)}
                  variant="accent"
                  size="lg"
                  className="w-full font-bold shadow-lg"
                >
                  <CheckCircle2 className="w-5 h-5 mr-2" />
                  Accept ₹{net}
                </Button>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="rounded-3xl border-gray-200 p-8 text-center bg-white space-y-3">
          <div className="w-12 h-12 rounded-full bg-gray-100 text-gray-600 flex items-center justify-center mx-auto">
            <Radio className="w-6 h-6" />
          </div>
          <h3 className="text-lg font-bold text-[#111111]">
            {profile.availability === "ONLINE"
              ? "No nearby ride requests yet"
              : "Go Online to Receive Ride Requests"}
          </h3>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {profile.availability === "ONLINE"
              ? "You are online. Real passenger ride requests will appear here as soon as they are created."
              : "Toggle your availability switch in the sidebar once your vehicle is registered."}
          </p>
        </Card>
      )}

      {/* Quick History */}
      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-bold text-[#111111]">Recent Completed Trips</h3>
          <Link href="/driver/history">
            <Button variant="ghost" size="sm">
              View All History
              <ArrowRight className="w-4 h-4 ml-1" />
            </Button>
          </Link>
        </div>

        {recentTrips.length === 0 ? (
          <div className="py-8 text-center text-xs text-gray-500 bg-[#F5F6F7] rounded-2xl">
            No completed trips yet.
          </div>
        ) : (
          <div className="divide-y divide-gray-100 text-xs">
            {recentTrips.map((item: any) => (
              <div key={item.id} className="py-3 flex items-center justify-between">
                <div>
                  <span className="font-bold text-[#111111]">
                    {item.pickupAddress} → {item.dropoffAddress}
                  </span>
                  <div className="text-gray-400">
                    {item.id.slice(0, 8)} • {new Date(item.createdAt).toLocaleString()}
                  </div>
                </div>
                <div className="text-right">
                  <span className="font-bold text-emerald-700">
                    ₹{item.driverEarning || 0} Net
                  </span>
                  <div className="text-gray-400">
                    Gross: ₹{item.finalFare || item.suggestedFare || 0}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
