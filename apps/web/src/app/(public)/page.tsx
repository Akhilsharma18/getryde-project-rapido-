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
  ShieldCheck,
  Users,
  CheckCircle2,
  HelpCircle,
  PhoneCall,
  Sparkles,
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
    setIsLocating(true);
    if ("geolocation" in navigator) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setPickup(`${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)}`);
          setIsLocating(false);
        },
        () => {
          setPickup("Current GPS Location");
          setIsLocating(false);
        }
      );
    } else {
      setIsLocating(false);
    }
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
      tagline: "Solo & Fast",
      eta: "2 mins",
      fareEstimate: "₹45",
      desc: "Beat peak-hour traffic at the lowest price.",
      badge: "Fastest",
      capacity: "1 Passenger",
    },
    {
      id: "AUTO" as const,
      name: "Auto",
      icon: Navigation,
      tagline: "City Favorite",
      eta: "4 mins",
      fareEstimate: "₹85",
      desc: "Spacious 3-seater with doorstep pickup.",
      badge: "Popular",
      capacity: "3 Passengers",
    },
    {
      id: "CAR" as const,
      name: "Car",
      icon: Car,
      tagline: "Comfort & AC",
      eta: "6 mins",
      fareEstimate: "₹160",
      desc: "Clean sedans & hatchbacks with climate control.",
      badge: "Premium",
      capacity: "4 Passengers",
    },
  ];

  const pageLinks = [
    {
      title: "How It Works",
      desc: "See how booking, fare negotiation, and pooling work.",
      href: "/how-it-works",
      icon: Sparkles,
    },
    {
      title: "Safety & Protection",
      desc: "Verified drivers, live trip sharing, and 24/7 support.",
      href: "/safety",
      icon: ShieldCheck,
    },
    {
      title: "About GETRYDE",
      desc: "Our mission, transparent pricing, and zero-surge model.",
      href: "/about",
      icon: HelpCircle,
    },
    {
      title: "Contact & Support",
      desc: "Reach our support team for rider or driver help.",
      href: "/contact",
      icon: PhoneCall,
    },
  ];

  return (
    <div className="flex flex-col min-h-screen pb-14 md:pb-0">
      {/* 1. HERO SECTION & MOBILE-FRIENDLY BOOKING CARD */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#F5F6F7] via-white to-white pt-8 pb-12 sm:pt-14 sm:pb-16 lg:pt-20 lg:pb-20 border-b border-[#E5E7EB]">
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#E5E7EB_1px,transparent_1px),linear-gradient(to_bottom,#E5E7EB_1px,transparent_1px)] bg-[size:3rem_3rem] [mask-image:radial-gradient(ellipse_60%_50%_at_50%_0%,#000_70%,transparent_100%)] opacity-30 pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Heading, Value Proposition & CTAs */}
            <div className="lg:col-span-7 space-y-6 sm:space-y-8 text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-[#E5E7EB] shadow-xs">
                <span className="flex h-2 w-2 rounded-full bg-[#B9F227]"></span>
                <span className="text-xs font-bold uppercase tracking-wider text-[#111111]">
                  Next-Gen Mobility Platform
                </span>
              </div>

              <h1 className="text-3xl sm:text-5xl lg:text-6xl font-black text-[#111111] tracking-tight leading-[1.12]">
                Your city. <br className="hidden sm:inline" />
                Your journey. <br />
                <span className="relative inline-block mt-1">
                  <span className="relative z-10">Your GETRYDE.</span>
                  <span className="absolute bottom-1.5 left-0 right-0 h-3.5 bg-[#B9F227] -rotate-1 -z-0 rounded-sm"></span>
                </span>
              </h1>

              <p className="text-base sm:text-lg lg:text-xl text-gray-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Book a <strong>Bike</strong>, <strong>Auto</strong>, or <strong>Car</strong> with
                live fare negotiation, shared corridor pooling, and complete transparent pricing
                for both riders and drivers.
              </p>

              {/* Action Buttons */}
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

              {/* Honest Live Fleet Status */}
              <div className="text-xs font-semibold text-gray-600">
                {nearbyCount && nearbyCount > 0
                  ? `${nearbyCount} verified driver${nearbyCount === 1 ? "" : "s"} currently online`
                  : "No nearby drivers available yet."}
              </div>

              {/* Quick Trust Badges */}
              <div className="grid grid-cols-3 gap-3 pt-4 border-t border-[#E5E7EB] max-w-md mx-auto lg:mx-0 text-center lg:text-left">
                <div>
                  <div className="text-xl sm:text-2xl font-black text-[#111111]">₹0</div>
                  <div className="text-[11px] sm:text-xs text-gray-500 font-medium">Hidden Surges</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-black text-[#111111]">100%</div>
                  <div className="text-[11px] sm:text-xs text-gray-500 font-medium">Driver Take-Home</div>
                </div>
                <div>
                  <div className="text-xl sm:text-2xl font-black text-[#111111]">4.9★</div>
                  <div className="text-[11px] sm:text-xs text-gray-500 font-medium">Verified Safety</div>
                </div>
              </div>
            </div>

            {/* Right Column: Mobile-Optimized Android-Style Booking Card */}
            <div className="lg:col-span-5 w-full">
              <Card className="border border-gray-300 sm:border-2 sm:border-[#111111] shadow-xl sm:shadow-2xl bg-white rounded-3xl p-5 sm:p-7 relative overflow-hidden">
                <div className="flex items-center justify-between pb-4 border-b border-[#E5E7EB]">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black text-[#111111]">Where are you going?</h2>
                    <p className="text-xs text-gray-500">Fast pickup & real-time negotiation</p>
                  </div>
                  <Badge variant="accent">Instant</Badge>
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
                          {isLocating ? "Locating..." : "Use GPS"}
                        </button>
                      </div>
                      <div className="relative">
                        <div className="absolute left-3.5 top-3 text-emerald-600">
                          <MapPin className="w-4 h-4 fill-emerald-600 text-white" />
                        </div>
                        <input
                          type="text"
                          placeholder="Current location or pickup address"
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
                      Select Vehicle Category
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

      {/* 2. CLICK-TO-OPEN PAGES DIRECTORY */}
      <section className="py-10 sm:py-12 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {pageLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="group p-5 rounded-2xl border border-[#E5E7EB] bg-white hover:border-[#111111] hover:shadow-md transition-all flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="p-2.5 rounded-xl bg-[#F5F6F7] text-[#111111] group-hover:bg-[#B9F227] transition-colors">
                      <Icon className="w-5 h-5" />
                    </div>
                    <ArrowRight className="w-4 h-4 text-gray-400 group-hover:text-[#111111] group-hover:translate-x-0.5 transition-all" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-[#111111]">{item.title}</h3>
                    <p className="text-xs text-gray-600 mt-1">{item.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
