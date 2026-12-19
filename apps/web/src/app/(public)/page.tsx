"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiClient } from "@/services/api-client";
import { useAuthStore } from "@/store/auth-store";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Bike,
  Car,
  Navigation,
  MapPin,
  ArrowRight,
  Users,
  CheckCircle2,
} from "lucide-react";

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated } = useAuthStore();
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [selectedVehicle, setSelectedVehicle] = useState<"BIKE" | "AUTO" | "CAR">("AUTO");
  const [isLocating, setIsLocating] = useState(false);
  const [nearbyCount, setNearbyCount] = useState<number | null>(null);

  useEffect(() => {
    apiClient
      .get("/rides/nearby-drivers")
      .then((res) => setNearbyCount(res.data?.data?.count ?? 0))
      .catch(() => setNearbyCount(0));
  }, []);

  const handleGetCurrentLocation = () => {
    if (!("geolocation" in navigator)) return;
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${latitude}&lon=${longitude}`
          );
          if (res.ok) {
            const data = await res.json();
            if (data?.display_name) {
              const shortAddress = data.display_name.split(",").slice(0, 3).join(",").trim();
              setPickup(shortAddress);
              setIsLocating(false);
              return;
            }
          }
        } catch {
          // Fallback to coordinates if reverse-geocoding is unavailable
        }
        setPickup(`${latitude.toFixed(5)}, ${longitude.toFixed(5)}`);
        setIsLocating(false);
      },
      () => {
        setIsLocating(false);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  };

  const handleSearchRide = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      router.push("/login");
      return;
    }
    const query = new URLSearchParams({
      ...(pickup ? { pickup } : {}),
      ...(destination ? { destination } : {}),
      vehicle: selectedVehicle,
    });
    router.push(`/rider/book-ride?${query.toString()}`);
  };

  const vehicleOptions = [
    {
      id: "BIKE" as const,
      name: "Bike",
      icon: Bike,
      fareEstimate: "₹45",
      badge: "Fastest",
    },
    {
      id: "AUTO" as const,
      name: "Auto",
      icon: Navigation,
      fareEstimate: "₹85",
      badge: "Popular",
    },
    {
      id: "CAR" as const,
      name: "Car",
      icon: Car,
      fareEstimate: "₹160",
      badge: "Comfort",
    },
  ];

  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)] pb-14 md:pb-0 bg-gradient-to-b from-[#F5F6F7] via-white to-white">
      <section className="relative flex-1 flex items-center py-8 sm:py-14 lg:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Clean App Heading & CTAs */}
            <div className="lg:col-span-6 space-y-5 text-center lg:text-left">
              <h1 className="text-3xl sm:text-5xl font-black text-[#111111] tracking-tight leading-[1.12]">
                Your city. <br className="hidden sm:inline" />
                Your ride. <br />
                <span className="relative inline-block mt-1">
                  <span className="relative z-10">GETRYDE.</span>
                  <span className="absolute bottom-1.5 left-0 right-0 h-3.5 bg-[#B9F227] -rotate-1 -z-0 rounded-sm"></span>
                </span>
              </h1>

              <p className="text-sm sm:text-base text-gray-600 max-w-md mx-auto lg:mx-0">
                Book a Bike, Auto, or Car with live GPS pickup and transparent fare negotiation.
              </p>

              <div className="flex flex-col sm:flex-row items-center justify-center lg:justify-start gap-3 pt-1">
                <Link href={isAuthenticated ? "/rider/book-ride" : "/register"} className="w-full sm:w-auto">
                  <Button variant="primary" size="lg" className="w-full sm:w-auto px-7 font-bold shadow-md">
                    {isAuthenticated ? "Book a Ride" : "Get Started"}
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </Link>
                <Link href="/register" className="w-full sm:w-auto">
                  <Button variant="outline" size="lg" className="w-full sm:w-auto border-gray-300 font-bold">
                    Become a Driver
                  </Button>
                </Link>
              </div>

              <div className="text-xs font-semibold text-gray-600">
                {nearbyCount && nearbyCount > 0
                  ? `${nearbyCount} verified driver${nearbyCount === 1 ? "" : "s"} currently online`
                  : "No nearby drivers available yet."}
              </div>
            </div>

            {/* Right Column: Live Ride Booking Card */}
            <div className="lg:col-span-6 w-full">
              <Card className="border border-gray-300 sm:border-2 sm:border-[#111111] shadow-xl bg-white rounded-3xl p-5 sm:p-7">
                <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-[#111111]">Where are you going?</h2>
                    <p className="text-xs text-gray-500">Live GPS pickup & instant booking</p>
                  </div>
                  <Badge variant="accent">Live</Badge>
                </div>

                <form onSubmit={handleSearchRide} className="space-y-4 pt-4">
                  <div className="relative space-y-3 pl-3">
                    <div className="absolute left-[22px] top-6 bottom-6 w-0.5 bg-gray-200 -z-0" />

                    {/* Pickup */}
                    <div className="relative z-10 space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">
                          Pickup Location
                        </span>
                        <button
                          type="button"
                          onClick={handleGetCurrentLocation}
                          className="text-[#111111] hover:text-[#B9F227] font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                        >
                          <Navigation className="w-3 h-3" />
                          {isLocating ? "Getting live GPS..." : "Use Live GPS"}
                        </button>
                      </div>
                      <div className="relative">
                        <div className="absolute left-3.5 top-3 text-emerald-600">
                          <MapPin className="w-4 h-4 fill-emerald-600 text-white" />
                        </div>
                        <input
                          type="text"
                          placeholder="Enter pickup or tap Use Live GPS"
                          value={pickup}
                          onChange={(e) => setPickup(e.target.value)}
                          className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm focus:border-[#111111] focus:ring-2 focus:ring-[#B9F227]/40 outline-none transition-all"
                        />
                      </div>
                    </div>

                    {/* Destination */}
                    <div className="relative z-10 space-y-1">
                      <span className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">
                        Drop-off Destination
                      </span>
                      <div className="relative">
                        <div className="absolute left-3.5 top-3 text-red-500">
                          <MapPin className="w-4 h-4 fill-red-500 text-white" />
                        </div>
                        <input
                          type="text"
                          placeholder="Search destination or landmark"
                          value={destination}
                          onChange={(e) => setDestination(e.target.value)}
                          className="w-full pl-10 pr-3 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm focus:border-[#111111] focus:ring-2 focus:ring-[#B9F227]/40 outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  {/* Vehicle Picker */}
                  <div className="space-y-1.5 pt-1">
                    <label className="text-[11px] font-bold text-gray-600 uppercase tracking-wide">
                      Select Vehicle
                    </label>
                    <div className="grid grid-cols-3 gap-2">
                      {vehicleOptions.map((v) => {
                        const Icon = v.icon;
                        const isSelected = selectedVehicle === v.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => setSelectedVehicle(v.id)}
                            className={`p-2.5 sm:p-3 rounded-2xl border text-left transition-all active:scale-95 ${
                              isSelected
                                ? "border-[#111111] bg-[#111111] text-white shadow-sm"
                                : "border-gray-200 bg-white hover:border-gray-300 text-gray-900"
                            }`}
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <Icon
                                className={`w-4 h-4 sm:w-5 sm:h-5 ${
                                  isSelected ? "text-[#B9F227]" : "text-gray-700"
                                }`}
                              />
                              <span
                                className={`text-[9px] font-bold px-1 py-0.2 rounded ${
                                  isSelected
                                    ? "bg-[#B9F227] text-[#111111]"
                                    : "bg-gray-100 text-gray-600"
                                }`}
                              >
                                {v.badge}
                              </span>
                            </div>
                            <div className="font-bold text-xs sm:text-sm">{v.name}</div>
                            <div
                              className={`text-[10px] sm:text-xs font-semibold ${
                                isSelected ? "text-gray-300" : "text-gray-500"
                              }`}
                            >
                              from {v.fareEstimate}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* CTA Submit Button */}
                  <Button
                    type="submit"
                    variant="accent"
                    size="lg"
                    className="w-full text-sm sm:text-base font-bold shadow-md py-3.5"
                  >
                    Find Rides & Estimate Fare
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>

                  <div className="flex items-center justify-center gap-3 text-[11px] text-gray-500 pt-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-gray-700">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      Fare Negotiation
                    </span>
                    <span>•</span>
                    <span className="inline-flex items-center gap-1 font-semibold text-gray-700">
                      <Users className="w-3.5 h-3.5 text-blue-600" />
                      Smart Pooling
                    </span>
                  </div>
                </form>
              </Card>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
