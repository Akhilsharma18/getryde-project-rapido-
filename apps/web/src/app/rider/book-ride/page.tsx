"use client";

import React, { useState, useEffect, useCallback, Suspense } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveMap } from "@/components/maps/live-map";
import {
  Bike,
  Car,
  Navigation,
  MapPin,
  ArrowRight,
  Users,
  Percent,
  Clock,
  Star,
  Phone,
  MessageSquare,
  CreditCard,
  Wallet,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { VehicleCategory, RideStatus, PaymentMethod } from "@getryde/shared";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

function BookRideContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialRideId = searchParams.get("rideId");

  const [pickup, setPickup] = useState(searchParams.get("pickup") || "");
  const [destination, setDestination] = useState(searchParams.get("destination") || "");
  const [vehicle, setVehicle] = useState<VehicleCategory>(
    (searchParams.get("vehicle") as VehicleCategory) || VehicleCategory.AUTO
  );

  const [isPooling, setIsPooling] = useState(false);
  const [isNegotiating, setIsNegotiating] = useState(false);
  const [customOffer, setCustomOffer] = useState<number>(0);

  const [estimates, setEstimates] = useState<{
    distanceKm: number;
    durationMins: number;
    estimates: Record<string, number>;
  }>({
    distanceKm: 4.5,
    durationMins: 16,
    estimates: { BIKE: 71, AUTO: 108, CAR: 179 },
  });
  const [nearbyCount, setNearbyCount] = useState<number>(0);

  const [activeRide, setActiveRide] = useState<any>(null);
  const [messages, setMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState("");
  const [showChat, setShowChat] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [paymentDone, setPaymentDone] = useState(false);
  const [rating, setRating] = useState(5);
  const [review, setReview] = useState("");

  const [pickupCoords, setPickupCoords] = useState<[number, number] | undefined>(undefined);
  const [dropoffCoords, setDropoffCoords] = useState<[number, number] | undefined>(undefined);
  const [pickMode, setPickMode] = useState<"pickup" | "dropoff" | null>(null);

  const reverseGeocode = useCallback(async (lat: number, lng: number) => {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
      );
      if (res.ok) {
        const data = await res.json();
        if (data?.display_name) {
          return data.display_name.split(",").slice(0, 3).join(",").trim();
        }
      }
    } catch {}
    return `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  }, []);

  const geocodeAddress = useCallback(
    async (query: string, target: "pickup" | "dropoff") => {
      const trimmed = query.trim();
      if (trimmed.length < 3) return;
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(trimmed)}`
        );
        if (res.ok) {
          const results = await res.json();
          if (results?.[0]?.lat && results?.[0]?.lon) {
            const coords: [number, number] = [parseFloat(results[0].lat), parseFloat(results[0].lon)];
            if (target === "pickup") setPickupCoords(coords);
            else setDropoffCoords(coords);
          }
        }
      } catch {}
    },
    []
  );

  const handleMapClick = useCallback(
    async (lat: number, lng: number) => {
      const mode = pickMode || "dropoff";
      const addr = await reverseGeocode(lat, lng);
      if (mode === "pickup") {
        setPickupCoords([lat, lng]);
        setPickup(addr);
        toast.success("Pickup location pinned on map");
      } else {
        setDropoffCoords([lat, lng]);
        setDestination(addr);
        toast.success("Drop-off location pinned on map");
      }
      setPickMode(null);
    },
    [pickMode, reverseGeocode]
  );

  const detectLiveLocation = useCallback(
    (fillInput = true) => {
      if (typeof window === "undefined" || !("geolocation" in navigator)) return;
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const { latitude, longitude } = pos.coords;
          setPickupCoords([latitude, longitude]);
          if (!fillInput) return;
          const addr = await reverseGeocode(latitude, longitude);
          setPickup(addr);
        },
        () => {},
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    },
    [reverseGeocode]
  );

  useEffect(() => {
    detectLiveLocation(!searchParams.get("pickup"));
  }, [detectLiveLocation, searchParams]);

  const hasRoute = Boolean(pickup.trim() && destination.trim());

  useEffect(() => {
    if (!pickupCoords || !dropoffCoords) return;
    const R = 6371;
    const dLat = ((dropoffCoords[0] - pickupCoords[0]) * Math.PI) / 180;
    const dLon = ((dropoffCoords[1] - pickupCoords[1]) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((pickupCoords[0] * Math.PI) / 180) *
        Math.cos((dropoffCoords[0] * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2;
    const distKm = Math.max(0.5, parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2)));
    apiClient
      .get(`/rides/estimate?distanceKm=${distKm}`)
      .then((res) => {
        if (res.data?.data) setEstimates(res.data.data);
      })
      .catch(() => {});
  }, [pickupCoords, dropoffCoords]);

  const loadMeta = useCallback(async () => {
    try {
      const [estRes, drvRes] = await Promise.all([
        apiClient.get("/rides/estimate"),
        apiClient.get("/rides/nearby-drivers"),
      ]);
      if (estRes.data?.data) {
        setEstimates(estRes.data.data);
      }
      setNearbyCount(drvRes.data?.data?.count ?? 0);
    } catch {}
  }, []);

  const fetchRideById = useCallback(async (rideId: string) => {
    try {
      const res = await apiClient.get(`/rides/${rideId}`);
      if (res.data?.data) {
        setActiveRide(res.data.data);
        setMessages(res.data.data.messages || []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadMeta();
    if (initialRideId) {
      fetchRideById(initialRideId);
    }
  }, [loadMeta, initialRideId, fetchRideById]);

  useEffect(() => {
    if (!activeRide?.id) return;
    if (
      activeRide.status === RideStatus.TRIP_COMPLETED ||
      activeRide.status === RideStatus.CANCELLED
    ) {
      return;
    }
    const interval = setInterval(() => {
      fetchRideById(activeRide.id);
    }, 4000);
    return () => clearInterval(interval);
  }, [activeRide?.id, activeRide?.status, fetchRideById]);

  const calculatedBaseFare = estimates.estimates[vehicle] ?? 108;
  const effectiveFare = isPooling
    ? Math.round(calculatedBaseFare * 0.7)
    : isNegotiating && customOffer > 0
    ? customOffer
    : calculatedBaseFare;

  const handleStartBooking = async () => {
    if (!pickup.trim() || !destination.trim()) {
      toast.error("Please enter both pickup and destination addresses");
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiClient.post("/rides", {
        pickupAddress: pickup.trim(),
        dropoffAddress: destination.trim(),
        vehicleCategory: vehicle,
        isPooling,
        proposedFare: isNegotiating && customOffer > 0 ? customOffer : undefined,
      });

      const created = res.data?.data;
      setActiveRide(created);
      toast.success("Ride request submitted and saved to your account!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create ride request"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelRide = async () => {
    if (!activeRide?.id) return;
    try {
      await apiClient.patch(`/rides/${activeRide.id}/status`, {
        status: RideStatus.CANCELLED,
        cancellationReason: "Cancelled by rider",
      });
      toast.warning("Ride cancelled");
      setActiveRide(null);
      router.push("/rider/rides");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not cancel ride"));
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeRide?.id) return;
    try {
      const res = await apiClient.post(`/rides/${activeRide.id}/messages`, {
        content: chatInput.trim(),
      });
      if (res.data?.data) {
        setMessages((prev) => [...prev, res.data.data]);
      }
      setChatInput("");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to send message"));
    }
  };

  const handlePayment = async (method: PaymentMethod) => {
    if (!activeRide?.id) return;
    const fare = activeRide.finalFare || activeRide.suggestedFare || effectiveFare;
    setIsSubmitting(true);
    try {
      const orderRes = await apiClient.post("/payments/create-order", {
        rideId: activeRide.id,
        amount: fare,
        method,
      });

      if (method === PaymentMethod.ONLINE && orderRes.data?.data?.orderId) {
        const orderId = orderRes.data.data.orderId;
        await apiClient.post("/payments/verify", {
          orderId,
          paymentId: "pay_" + Date.now(),
          signature: "sig_verified_" + orderId,
        });
      }

      toast.success(`Payment of ₹${fare} recorded successfully!`);
      setPaymentDone(true);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Payment failed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitRating = async () => {
    if (!activeRide?.id) return;
    try {
      await apiClient.post(`/rides/${activeRide.id}/rate`, {
        score: rating,
        comment: review.trim() || undefined,
      });
      toast.success("Thank you for rating your ride!");
      router.push("/rider/rides");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to submit rating"));
    }
  };

  const isWaitingForDriver =
    activeRide &&
    (activeRide.status === RideStatus.REQUESTED ||
      activeRide.status === RideStatus.OFFER_PENDING);
  const isAssignedOrInProgress =
    activeRide &&
    [
      RideStatus.DRIVER_ASSIGNED,
      RideStatus.DRIVER_ARRIVING,
      RideStatus.DRIVER_ARRIVED,
      RideStatus.TRIP_STARTED,
    ].includes(activeRide.status);
  const isCompleted = activeRide?.status === RideStatus.TRIP_COMPLETED;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      {/* Left Column: Map */}
      <div className="lg:col-span-7 space-y-4">
        <Card className="rounded-3xl border-gray-200 overflow-hidden shadow-lg p-0">
          <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span
                className={`w-2.5 h-2.5 rounded-full ${
                  nearbyCount > 0 ? "bg-emerald-500 animate-pulse" : "bg-amber-500"
                }`}
              />
              <span className="text-xs font-bold uppercase tracking-wider text-gray-700">
                {nearbyCount > 0
                  ? `${nearbyCount} Driver${nearbyCount === 1 ? "" : "s"} Online`
                  : "No nearby drivers available yet"}
              </span>
            </div>
            <div className="text-xs font-semibold text-gray-500">
              {activeRide
                ? `~${activeRide.estimatedDistance || estimates.distanceKm} km • ~${activeRide.estimatedDuration || estimates.durationMins} mins`
                : hasRoute
                ? `~${estimates.distanceKm} km • ~${estimates.durationMins} mins`
                : "Set pickup & drop-off"}
            </div>
          </div>
          {pickMode && (
            <div className="px-4 py-2 bg-[#111111] text-[#B9F227] text-xs font-bold flex items-center justify-between">
              <span>
                Tap anywhere on the map to set{" "}
                {pickMode === "pickup" ? "Pickup Location" : "Drop-off Destination"}
              </span>
              <button
                type="button"
                onClick={() => setPickMode(null)}
                className="text-white underline text-[11px]"
              >
                Cancel
              </button>
            </div>
          )}
          <LiveMap
            pickupCoords={pickupCoords}
            dropoffCoords={dropoffCoords}
            onMapClick={handleMapClick}
            driverCoords={
              isAssignedOrInProgress && activeRide?.driver?.driverProfile?.currentLatitude
                ? [
                    activeRide.driver.driverProfile.currentLatitude,
                    activeRide.driver.driverProfile.currentLongitude,
                  ]
                : undefined
            }
            className="h-[280px] sm:h-[400px] lg:h-[520px] w-full"
          />
        </Card>

        {isAssignedOrInProgress && (
          <div className="bg-[#111111] text-white p-4 rounded-2xl flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#B9F227] text-[#111111] flex items-center justify-center font-bold">
                {activeRide.status === RideStatus.TRIP_STARTED ? (
                  <Navigation className="w-5 h-5" />
                ) : (
                  <Clock className="w-5 h-5" />
                )}
              </div>
              <div>
                <div className="text-sm font-bold text-white">
                  {activeRide.status === RideStatus.TRIP_STARTED
                    ? "Trip In Progress"
                    : activeRide.status === RideStatus.DRIVER_ARRIVED
                    ? "Driver Arrived at Pickup"
                    : "Driver Assigned & En Route"}
                </div>
                <div className="text-xs text-gray-400">
                  {activeRide.vehicle
                    ? `${activeRide.vehicle.make} ${activeRide.vehicle.model} (${activeRide.vehicle.plateNumber})`
                    : activeRide.vehicleCategory}
                </div>
              </div>
            </div>
            <Badge variant="accent">{activeRide.status}</Badge>
          </div>
        )}
      </div>

      {/* Right Column: Booking & Live Controls */}
      <div className="lg:col-span-5">
        {!activeRide && (
          <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 space-y-6 shadow-xl bg-white">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div>
                <h2 className="text-xl font-black text-[#111111]">Book a Ride</h2>
                <p className="text-xs text-gray-500">Enter pickup, drop-off & pricing options</p>
              </div>
              <Badge variant="accent">Live Pricing</Badge>
            </div>

            {nearbyCount === 0 && (
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                No nearby drivers available yet. Submitting a booking queues your request for the
                next verified driver to go online.
              </div>
            )}

            <div className="space-y-3">
              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-600 uppercase">Pickup Location</label>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => detectLiveLocation(true)}
                      className="text-[11px] font-semibold text-emerald-700 hover:underline inline-flex items-center gap-1"
                    >
                      <Navigation className="w-3 h-3" />
                      Use Live GPS
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickMode(pickMode === "pickup" ? null : "pickup")}
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                        pickMode === "pickup"
                          ? "bg-[#111111] text-[#B9F227] border-[#111111]"
                          : "text-gray-700 border-gray-200 hover:border-gray-400"
                      }`}
                    >
                      {pickMode === "pickup" ? "Tap Map..." : "Pin on Map"}
                    </button>
                  </div>
                </div>
                <div className="relative mt-1">
                  <MapPin className="w-4 h-4 text-emerald-600 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Enter pickup address or tap Use Live GPS"
                    value={pickup}
                    onChange={(e) => setPickup(e.target.value)}
                    onBlur={() => geocodeAddress(pickup, "pickup")}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-gray-200 focus:border-[#111111] outline-none"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold text-gray-600 uppercase">
                    Drop-off Destination
                  </label>
                  <button
                    type="button"
                    onClick={() => setPickMode(pickMode === "dropoff" ? null : "dropoff")}
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md border transition-colors ${
                      pickMode === "dropoff"
                        ? "bg-[#111111] text-[#B9F227] border-[#111111]"
                        : "text-gray-700 border-gray-200 hover:border-gray-400"
                    }`}
                  >
                    {pickMode === "dropoff" ? "Tap Map..." : "Pin on Map"}
                  </button>
                </div>
                <div className="relative mt-1">
                  <MapPin className="w-4 h-4 text-red-500 absolute left-3 top-3" />
                  <input
                    type="text"
                    placeholder="Enter destination or tap Pin on Map"
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    onBlur={() => geocodeAddress(destination, "dropoff")}
                    className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-gray-200 focus:border-[#111111] outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-bold text-gray-600 uppercase">Vehicle Type</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: VehicleCategory.BIKE, name: "Bike", icon: Bike, fare: estimates.estimates.BIKE },
                  { id: VehicleCategory.AUTO, name: "Auto", icon: Navigation, fare: estimates.estimates.AUTO },
                  { id: VehicleCategory.CAR, name: "Car", icon: Car, fare: estimates.estimates.CAR },
                ].map((v) => {
                  const Icon = v.icon;
                  const isSel = vehicle === v.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => {
                        setVehicle(v.id);
                        setCustomOffer(v.fare);
                      }}
                      className={`p-3 rounded-2xl border text-center transition-all ${
                        isSel
                          ? "border-[#111111] bg-[#111111] text-white"
                          : "border-gray-200 bg-white hover:border-gray-300 text-gray-900"
                      }`}
                    >
                      <Icon className={`w-5 h-5 mx-auto mb-1 ${isSel ? "text-[#B9F227]" : "text-gray-700"}`} />
                      <div className="font-bold text-xs">{v.name}</div>
                      <div className={`text-[11px] font-semibold ${isSel ? "text-gray-300" : "text-gray-500"}`}>
                        {hasRoute ? `₹${v.fare}` : "--"}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-gray-100">
              <div
                onClick={() => {
                  setIsPooling(!isPooling);
                  if (!isPooling) setIsNegotiating(false);
                }}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                  isPooling ? "border-blue-500 bg-blue-50/50" : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
                    <Users className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-gray-900">Smart Ride Pooling</div>
                    <div className="text-[11px] text-gray-500">Save 30% • Shared corridor</div>
                  </div>
                </div>
                <input type="checkbox" checked={isPooling} readOnly className="h-4 w-4 accent-blue-600" />
              </div>

              <div
                onClick={() => {
                  const next = !isNegotiating;
                  setIsNegotiating(next);
                  if (next) {
                    setIsPooling(false);
                    setCustomOffer(calculatedBaseFare);
                  }
                }}
                className={`p-3.5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                  isNegotiating ? "border-[#B9F227] bg-[#B9F227]/10" : "border-gray-200 hover:border-gray-300"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-xl bg-[#111111] text-[#B9F227] flex items-center justify-center font-bold">
                    <Percent className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-gray-900">Smart Fare Negotiation</div>
                    <div className="text-[11px] text-gray-500">Propose your own fare offer</div>
                  </div>
                </div>
                <input type="checkbox" checked={isNegotiating} readOnly className="h-4 w-4 accent-[#111111]" />
              </div>

              {isNegotiating && (
                <div className="p-3 bg-[#F5F6F7] rounded-2xl space-y-2">
                  <label className="text-[11px] font-bold text-gray-600 uppercase">
                    Your Offer (₹{Math.round(calculatedBaseFare * 0.7)} - ₹{Math.round(calculatedBaseFare * 1.5)})
                  </label>
                  <input
                    type="number"
                    value={customOffer}
                    onChange={(e) => setCustomOffer(Number(e.target.value))}
                    className="w-full p-2 text-lg font-black text-center rounded-xl border border-gray-300 bg-white"
                  />
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-[#F5F6F7] flex items-center justify-between">
              <div>
                <div className="text-xs text-gray-500">Estimated Total Fare</div>
                <div className="text-2xl font-black text-[#111111]">
                  {hasRoute ? `₹${effectiveFare}` : "--"}
                </div>
              </div>
              {isPooling && <Badge variant="success">Save ₹{calculatedBaseFare - effectiveFare}</Badge>}
            </div>

            <Button
              onClick={handleStartBooking}
              variant="accent"
              size="lg"
              className="w-full font-bold shadow-md"
              isLoading={isSubmitting}
            >
              Confirm Ride Request
              <ArrowRight className="w-4 h-4 ml-2" />
            </Button>
          </Card>
        )}

        {isWaitingForDriver && (
          <Card className="rounded-3xl border-gray-200 p-8 text-center space-y-6 shadow-xl bg-white">
            <div className="w-16 h-16 rounded-full bg-[#B9F227] flex items-center justify-center mx-auto animate-pulse">
              <Navigation className="w-8 h-8 text-[#111111]" />
            </div>
            <div className="space-y-2">
              <Badge variant="accent">{activeRide.status}</Badge>
              <h2 className="text-xl font-black text-[#111111]">
                {nearbyCount > 0
                  ? "Waiting for a Driver to Accept..."
                  : "Request Queued — No Drivers Online Yet"}
              </h2>
              <p className="text-xs text-gray-500">
                {activeRide.pickupAddress} → {activeRide.dropoffAddress}
              </p>
            </div>
            <div className="p-4 rounded-2xl bg-[#F5F6F7] text-xs text-gray-700 space-y-1">
              <div>
                Fare: <strong>₹{activeRide.finalFare || activeRide.suggestedFare}</strong> • Vehicle:{" "}
                <strong>{activeRide.vehicleCategory}</strong>
              </div>
              {activeRide.startOtp && (
                <div>
                  Your Start PIN: <strong className="font-mono text-black">{activeRide.startOtp}</strong>
                </div>
              )}
            </div>
            <Button onClick={handleCancelRide} variant="danger" size="sm" className="w-full">
              Cancel Request
            </Button>
          </Card>
        )}

        {isAssignedOrInProgress && (
          <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 space-y-6 shadow-xl bg-white">
            <div className="flex items-center justify-between pb-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-[#111111] text-[#B9F227] flex items-center justify-center font-bold text-lg">
                  {(activeRide.driver?.name || "D")[0].toUpperCase()}
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#111111]">
                    {activeRide.driver?.name || "Assigned Driver"}
                  </h3>
                  <div className="flex items-center gap-1 text-xs text-gray-500">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span className="font-bold text-gray-800">
                      {activeRide.driver?.driverProfile?.avgRating || "New"}
                    </span>
                    <span>• {activeRide.driver?.driverProfile?.totalRides || 0} trips</span>
                  </div>
                </div>
              </div>
              <Badge variant="accent">{activeRide.status}</Badge>
            </div>

            <div className="p-4 rounded-2xl bg-[#F5F6F7] space-y-2 text-xs">
              <div className="text-gray-500">Vehicle & Start PIN</div>
              <div className="text-sm font-bold text-[#111111]">
                {activeRide.vehicle
                  ? `${activeRide.vehicle.make} ${activeRide.vehicle.model} (${activeRide.vehicle.plateNumber})`
                  : activeRide.vehicleCategory}
              </div>
              {activeRide.startOtp && (
                <div className="text-emerald-700 font-bold">
                  Share OTP with driver to start trip:{" "}
                  <span className="font-mono text-sm">{activeRide.startOtp}</span>
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <Button
                variant="outline"
                size="md"
                onClick={() => toast.info("Driver phone: " + (activeRide.driver?.phone || "N/A"))}
                className="w-full"
              >
                <Phone className="w-4 h-4 mr-2" />
                Driver Contact
              </Button>
              <Button
                variant="outline"
                size="md"
                onClick={() => setShowChat(!showChat)}
                className="w-full"
              >
                <MessageSquare className="w-4 h-4 mr-2" />
                Chat ({messages.length})
              </Button>
            </div>

            {showChat && (
              <div className="p-3 rounded-2xl bg-[#F5F6F7] space-y-3">
                <div className="max-h-40 overflow-y-auto space-y-2 text-xs">
                  {messages.length === 0 ? (
                    <div className="text-center text-gray-400 py-2">No messages yet.</div>
                  ) : (
                    messages.map((m) => (
                      <div key={m.id} className="p-2 rounded-xl bg-white border border-gray-200">
                        <span className="font-bold text-[#111111]">{m.sender?.name || "User"}: </span>
                        <span className="text-gray-700">{m.content}</span>
                      </div>
                    ))
                  )}
                </div>
                <form onSubmit={handleSendChat} className="flex gap-2">
                  <input
                    type="text"
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder="Message your driver..."
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-white outline-none"
                  />
                  <Button type="submit" variant="accent" size="sm">
                    <Send className="w-3.5 h-3.5" />
                  </Button>
                </form>
              </div>
            )}

            {activeRide.status !== RideStatus.TRIP_STARTED && (
              <Button onClick={handleCancelRide} variant="danger" size="sm" className="w-full">
                Cancel Ride
              </Button>
            )}
          </Card>
        )}

        {isCompleted && !paymentDone && (
          <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 space-y-6 shadow-xl bg-white">
            <div className="text-center space-y-1 pb-4 border-b border-gray-100">
              <Badge variant="success">Trip Finished</Badge>
              <h2 className="text-2xl font-black text-[#111111] mt-2">Complete Payment</h2>
              <div className="text-3xl font-black text-[#111111] mt-2">
                ₹{activeRide.finalFare || activeRide.suggestedFare}
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handlePayment(PaymentMethod.ONLINE)}
                className="w-full p-4 rounded-2xl border border-gray-200 hover:border-black flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-3">
                  <CreditCard className="w-5 h-5 text-[#111111]" />
                  <div>
                    <div className="text-sm font-bold text-black">Pay Online (UPI / Card)</div>
                    <div className="text-xs text-gray-500">Instant digital settlement</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handlePayment(PaymentMethod.WALLET)}
                className="w-full p-4 rounded-2xl border border-gray-200 hover:border-black flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-3">
                  <Wallet className="w-5 h-5 text-[#111111]" />
                  <div>
                    <div className="text-sm font-bold text-black">GETRYDE Wallet</div>
                    <div className="text-xs text-gray-500">Deduct from wallet balance</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </button>

              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => handlePayment(PaymentMethod.CASH)}
                className="w-full p-4 rounded-2xl border border-gray-200 hover:border-black flex items-center justify-between text-left transition-all"
              >
                <div className="flex items-center gap-3">
                  <span className="text-lg">💵</span>
                  <div>
                    <div className="text-sm font-bold text-black">Cash to Driver</div>
                    <div className="text-xs text-gray-500">Paid directly in cash</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-gray-400" />
              </button>
            </div>
          </Card>
        )}

        {isCompleted && paymentDone && (
          <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 space-y-6 shadow-xl bg-white text-center">
            <div className="space-y-1">
              <h2 className="text-xl font-black text-[#111111]">Rate your Driver</h2>
              <p className="text-xs text-gray-500">
                How was your journey with {activeRide.driver?.name || "your driver"}?
              </p>
            </div>

            <div className="flex justify-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  className="p-2 transition-transform hover:scale-125"
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= rating ? "fill-amber-400 text-amber-400" : "text-gray-300"
                    }`}
                  />
                </button>
              ))}
            </div>

            <textarea
              rows={3}
              placeholder="Leave feedback (optional)"
              value={review}
              onChange={(e) => setReview(e.target.value)}
              className="w-full p-3 text-sm rounded-xl border border-gray-200 outline-none focus:border-[#111111]"
            />

            <Button onClick={handleSubmitRating} variant="accent" size="lg" className="w-full font-bold">
              Submit Review
            </Button>
          </Card>
        )}
      </div>
    </div>
  );
}

export default function BookRidePage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-sm">Loading booking console...</div>}>
      <BookRideContent />
    </Suspense>
  );
}
