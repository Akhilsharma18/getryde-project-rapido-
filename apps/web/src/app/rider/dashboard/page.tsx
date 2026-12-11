"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ArrowRight,
  Shield,
  Bot,
  Plus,
  Bell,
  Trash2,
  CheckCircle2,
  MapPin,
} from "lucide-react";
import { toast } from "sonner";
import { useAuthStore } from "@/store/auth-store";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function RiderDashboardPage() {
  const { user } = useAuthStore();
  const [dashboard, setDashboard] = useState<any>(null);
  const [nearbyCount, setNearbyCount] = useState<number>(0);
  const [isLoading, setIsLoading] = useState(true);

  const [showAddLocation, setShowAddLocation] = useState(false);
  const [locLabel, setLocLabel] = useState("");
  const [locAddress, setLocAddress] = useState("");

  const fetchDashboard = useCallback(async () => {
    try {
      const [dashRes, driversRes] = await Promise.all([
        apiClient.get("/rider/dashboard"),
        apiClient.get("/rides/nearby-drivers").catch(() => ({ data: { data: { count: 0 } } })),
      ]);
      setDashboard(dashRes.data?.data || null);
      setNearbyCount(driversRes.data?.data?.count ?? 0);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load rider dashboard"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  const handleAddLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!locLabel.trim() || !locAddress.trim()) {
      toast.error("Please provide both a label and address");
      return;
    }
    try {
      await apiClient.post("/rider/saved-locations", {
        label: locLabel.trim(),
        address: locAddress.trim(),
      });
      toast.success("Location saved");
      setLocLabel("");
      setLocAddress("");
      setShowAddLocation(false);
      fetchDashboard();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save location"));
    }
  };

  const handleDeleteLocation = async (id: string) => {
    try {
      await apiClient.delete(`/rider/saved-locations/${id}`);
      toast.info("Saved location removed");
      fetchDashboard();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to remove location"));
    }
  };

  const handleMarkNotificationsRead = async () => {
    try {
      await apiClient.patch("/rider/notifications/read-all");
      fetchDashboard();
    } catch {}
  };

  const stats = dashboard?.stats || {
    totalTripsTaken: 0,
    totalBookingsCount: 0,
    avgRating: 0,
    poolingSavings: 0,
    pooledTripsCount: 0,
    walletBalance: 0,
    safetyContactsCount: 0,
    unreadNotificationsCount: 0,
  };

  const recentRides = dashboard?.recentRides || [];
  const savedLocations = dashboard?.savedLocations || [];
  const notifications = dashboard?.notifications || [];
  const activeRide = dashboard?.activeRide || null;

  return (
    <div className="space-y-8">
      {/* Top Banner */}
      <div className="bg-[#111111] text-white p-8 rounded-3xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 relative z-10">
          <Badge variant="accent">Rider Hub</Badge>
          <h1 className="text-3xl font-black tracking-tight">
            Hello, {user?.name || "Rider"}
          </h1>
          <p className="text-gray-400 text-sm max-w-lg">
            {nearbyCount > 0
              ? `${nearbyCount} verified driver${nearbyCount === 1 ? "" : "s"} online and ready to accept your ride.`
              : "No nearby drivers available yet. You can still prepare a ride request or schedule ahead."}
          </p>
        </div>
        <div className="flex flex-wrap gap-3 relative z-10">
          <Link href="/rider/book-ride">
            <Button variant="accent" size="lg" className="font-bold">
              Book a Ride
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Link>
          <Link href="/rider/assistant">
            <Button
              variant="outline"
              size="lg"
              className="border-neutral-700 text-white hover:bg-neutral-800"
            >
              <Bot className="w-4 h-4 mr-2 text-[#B9F227]" />
              AI Assistant
            </Button>
          </Link>
        </div>
      </div>

      {/* Fresh User Onboarding Card */}
      {!isLoading && stats.totalBookingsCount === 0 && (
        <Card className="rounded-3xl border-2 border-[#B9F227] bg-white p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <Badge variant="accent">New Account Onboarding</Badge>
              <h2 className="text-lg font-black text-[#111111] mt-2">
                Welcome to GETRYDE, {user?.name}!
              </h2>
              <p className="text-xs text-gray-500">
                Your fresh rider profile is ready. Complete these optional steps to personalize your experience:
              </p>
            </div>
            <Link href="/rider/book-ride">
              <Button variant="primary" size="sm" className="font-bold">
                Request First Ride
                <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
              </Button>
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <Link
              href="/rider/profile"
              className="p-3.5 rounded-2xl bg-[#F5F6F7] hover:bg-gray-200 transition-colors flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-[#111111]">1. Add Emergency Contacts</div>
                <div className="text-gray-500">
                  {stats.safetyContactsCount > 0 ? "Completed" : "0 contacts added"}
                </div>
              </div>
              <CheckCircle2
                className={`w-4 h-4 ${
                  stats.safetyContactsCount > 0 ? "text-emerald-600" : "text-gray-300"
                }`}
              />
            </Link>
            <button
              type="button"
              onClick={() => setShowAddLocation(true)}
              className="p-3.5 rounded-2xl bg-[#F5F6F7] hover:bg-gray-200 transition-colors flex items-center justify-between text-left"
            >
              <div>
                <div className="font-bold text-[#111111]">2. Save Frequent Places</div>
                <div className="text-gray-500">
                  {savedLocations.length > 0 ? `${savedLocations.length} saved` : "0 locations saved"}
                </div>
              </div>
              <CheckCircle2
                className={`w-4 h-4 ${
                  savedLocations.length > 0 ? "text-emerald-600" : "text-gray-300"
                }`}
              />
            </button>
            <Link
              href="/rider/payments"
              className="p-3.5 rounded-2xl bg-[#F5F6F7] hover:bg-gray-200 transition-colors flex items-center justify-between"
            >
              <div>
                <div className="font-bold text-[#111111]">3. Set Up Wallet</div>
                <div className="text-gray-500">Balance: ₹{stats.walletBalance}</div>
              </div>
              <ArrowRight className="w-4 h-4 text-gray-400" />
            </Link>
          </div>
        </Card>
      )}

      {/* Active Ride Alert if any */}
      {activeRide && (
        <Card className="rounded-3xl border-2 border-[#111111] bg-[#111111] text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <Badge variant="accent">Active Ride • {activeRide.status}</Badge>
            <div className="text-base font-bold mt-2">
              {activeRide.pickupAddress} → {activeRide.dropoffAddress}
            </div>
            <div className="text-xs text-gray-400 mt-0.5">
              {activeRide.vehicleCategory} • Fare: ₹{activeRide.finalFare || activeRide.suggestedFare}
            </div>
          </div>
          <Link href={`/rider/book-ride?rideId=${activeRide.id}`}>
            <Button variant="accent" size="md" className="font-bold">
              Open Live Ride
              <ArrowRight className="w-4 h-4 ml-1.5" />
            </Button>
          </Link>
        </Card>
      )}

      {/* Quick Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="rounded-2xl p-5 border-gray-200">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">
            Completed Rides
          </div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            {stats.totalTripsTaken}
          </div>
          <div className="text-xs text-gray-500 font-semibold mt-1">
            {stats.avgRating > 0 ? `${stats.avgRating} Rider Rating` : "No ratings yet"}
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">
            Pooling Savings
          </div>
          <div className="text-3xl font-black text-emerald-600 mt-2">
            ₹{stats.poolingSavings}
          </div>
          <div className="text-xs text-gray-500 font-medium mt-1">
            Across {stats.pooledTripsCount} shared trips
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">
            GETRYDE Wallet
          </div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            ₹{stats.walletBalance}
          </div>
          <div className="text-xs text-gray-500 font-medium mt-1">
            <Link href="/rider/payments" className="underline">
              Manage wallet
            </Link>
          </div>
        </Card>

        <Card className="rounded-2xl p-5 border-gray-200">
          <div className="text-xs font-bold text-gray-500 uppercase tracking-wide">
            Safety Contacts
          </div>
          <div className="text-3xl font-black text-[#111111] mt-2">
            {stats.safetyContactsCount}
          </div>
          <div className="text-xs text-gray-500 font-semibold mt-1">
            <Link href="/rider/profile" className="underline">
              {stats.safetyContactsCount > 0 ? "SOS Ready" : "Add emergency contact"}
            </Link>
          </div>
        </Card>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Recent Rides Table */}
        <div className="lg:col-span-8 space-y-6">
          <Card className="rounded-3xl border-gray-200 p-6 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-[#111111]">Recent Journeys</h3>
                <p className="text-xs text-gray-500">Your recorded ride requests and receipts</p>
              </div>
              <Link href="/rider/rides">
                <Button variant="ghost" size="sm">
                  View All
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </Link>
            </div>

            {isLoading ? (
              <div className="py-8 text-center text-xs text-gray-400">Loading your journeys...</div>
            ) : recentRides.length === 0 ? (
              <div className="py-10 text-center space-y-3 bg-[#F5F6F7] rounded-2xl">
                <p className="text-sm font-bold text-gray-700">No rides yet</p>
                <p className="text-xs text-gray-500">
                  Your bookings and completed journeys will appear here once you take a ride.
                </p>
                <Link href="/rider/book-ride">
                  <Button variant="accent" size="sm" className="font-bold mt-2">
                    Book Your First Ride
                  </Button>
                </Link>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentRides.map((ride: any) => (
                  <div key={ride.id} className="py-4 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-[#F5F6F7] flex items-center justify-center font-bold text-xs text-[#111111]">
                        {ride.vehicleCategory === "BIKE"
                          ? "🏍️"
                          : ride.vehicleCategory === "AUTO"
                          ? "🛺"
                          : "🚗"}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#111111]">
                          {ride.pickupAddress} → {ride.dropoffAddress}
                        </div>
                        <div className="text-xs text-gray-500">
                          {new Date(ride.createdAt).toLocaleDateString()} • {ride.vehicleCategory}
                        </div>
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-sm font-black text-[#111111]">
                        ₹{ride.finalFare || ride.suggestedFare || 0}
                      </div>
                      <Badge
                        variant={
                          ride.status === "TRIP_COMPLETED"
                            ? "success"
                            : ride.status === "CANCELLED"
                            ? "danger"
                            : "accent"
                        }
                        className="text-[10px]"
                      >
                        {ride.status}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Notifications Card */}
          <Card className="rounded-3xl border-gray-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111111] flex items-center gap-2">
                <Bell className="w-4 h-4" />
                Notifications
                {stats.unreadNotificationsCount > 0 && (
                  <Badge variant="accent">{stats.unreadNotificationsCount} new</Badge>
                )}
              </h3>
              {notifications.length > 0 && (
                <button
                  type="button"
                  onClick={handleMarkNotificationsRead}
                  className="text-xs font-bold text-gray-500 hover:text-black"
                >
                  Mark all read
                </button>
              )}
            </div>

            {notifications.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-500 bg-[#F5F6F7] rounded-2xl">
                No notifications yet.
              </div>
            ) : (
              <div className="divide-y divide-gray-100 text-xs">
                {notifications.map((n: any) => (
                  <div key={n.id} className="py-3 flex items-start justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#111111]">{n.title}</div>
                      <div className="text-gray-600">{n.message}</div>
                    </div>
                    <span className="text-[10px] text-gray-400 whitespace-nowrap">
                      {new Date(n.createdAt).toLocaleDateString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Saved Locations & Safety */}
        <div className="lg:col-span-4 space-y-6">
          <Card className="rounded-3xl border-gray-200 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-[#111111]">Saved Locations</h3>
              <button
                type="button"
                onClick={() => setShowAddLocation(!showAddLocation)}
                className="text-xs font-bold text-[#111111] hover:underline flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                Add New
              </button>
            </div>

            {showAddLocation && (
              <form onSubmit={handleAddLocation} className="p-3 bg-[#F5F6F7] rounded-2xl space-y-2.5">
                <input
                  type="text"
                  placeholder="Label (e.g. Home, Work)"
                  value={locLabel}
                  onChange={(e) => setLocLabel(e.target.value)}
                  className="w-full p-2 text-xs rounded-xl border border-gray-200 bg-white outline-none"
                />
                <input
                  type="text"
                  placeholder="Full Address"
                  value={locAddress}
                  onChange={(e) => setLocAddress(e.target.value)}
                  className="w-full p-2 text-xs rounded-xl border border-gray-200 bg-white outline-none"
                />
                <Button type="submit" variant="accent" size="sm" className="w-full font-bold text-xs">
                  Save Location
                </Button>
              </form>
            )}

            {savedLocations.length === 0 ? (
              <div className="py-6 text-center text-xs text-gray-500 bg-[#F5F6F7] rounded-2xl">
                No saved locations yet. Click &quot;Add New&quot; to store frequent addresses.
              </div>
            ) : (
              <div className="space-y-3">
                {savedLocations.map((loc: any) => (
                  <div
                    key={loc.id}
                    className="flex items-center justify-between p-3 rounded-2xl bg-[#F5F6F7]"
                  >
                    <Link
                      href={`/rider/book-ride?destination=${encodeURIComponent(loc.address)}`}
                      className="flex items-center gap-3 flex-1 min-w-0"
                    >
                      <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-xs flex-shrink-0">
                        <MapPin className="w-4 h-4 text-[#111111]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#111111] truncate">{loc.label}</div>
                        <div className="text-xs text-gray-500 truncate">{loc.address}</div>
                      </div>
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteLocation(loc.id)}
                      className="p-1.5 text-gray-400 hover:text-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card className="rounded-3xl border border-red-200 bg-red-50/50 p-6 space-y-3">
            <div className="flex items-center gap-2 text-red-700 font-bold text-sm">
              <Shield className="w-5 h-5 text-red-600" />
              Safety Command
            </div>
            <p className="text-xs text-gray-600 leading-relaxed">
              Manage your emergency contacts in Profile &amp; Safety Settings so SOS alerts can notify
              people you trust.
            </p>
            <Link href="/safety">
              <Button variant="danger" size="sm" className="w-full font-bold">
                Emergency Assistance
              </Button>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
