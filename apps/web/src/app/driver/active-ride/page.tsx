"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LiveMap } from "@/components/maps/live-map";
import { Phone, MessageSquare, CheckCircle2, MapPin, Navigation, Send } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { RideStatus } from "@getryde/shared";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverActiveRidePage() {
  const router = useRouter();
  const [ride, setRide] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [otpInput, setOtpInput] = useState("");
  const [showChat, setShowChat] = useState(false);
  const [chatInput, setChatInput] = useState("");
  const [messages, setMessages] = useState<any[]>([]);

  const loadActiveRide = useCallback(async () => {
    try {
      const res = await apiClient.get("/driver/active-ride");
      const active = res.data?.data || null;
      setRide(active);
      setMessages(active?.messages || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load active ride"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadActiveRide();
    const timer = setInterval(loadActiveRide, 4000);
    return () => clearInterval(timer);
  }, [loadActiveRide]);

  const handleTransition = async (nextStatus: RideStatus) => {
    if (!ride?.id) return;
    try {
      await apiClient.patch(`/rides/${ride.id}/status`, {
        status: nextStatus,
        otp: nextStatus === RideStatus.TRIP_STARTED ? otpInput.trim() : undefined,
      });

      if (nextStatus === RideStatus.TRIP_COMPLETED) {
        toast.success(`Trip completed! Net payout of ₹${ride.driverEarning} credited.`);
        router.push("/driver/earnings");
      } else {
        toast.success(`Ride updated to ${nextStatus}`);
        loadActiveRide();
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to update trip status"));
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim() || !ride?.id) return;
    try {
      const res = await apiClient.post(`/rides/${ride.id}/messages`, {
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

  if (isLoading) {
    return (
      <Card className="rounded-3xl p-12 text-center text-sm text-gray-500">
        Loading active trip status...
      </Card>
    );
  }

  if (!ride) {
    return (
      <Card className="rounded-3xl border-gray-200 p-12 text-center bg-white space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-[#F5F6F7] flex items-center justify-center mx-auto">
          <Navigation className="w-7 h-7 text-gray-500" />
        </div>
        <h2 className="text-xl font-black text-[#111111]">No Active Trip Right Now</h2>
        <p className="text-xs text-gray-500 max-w-sm mx-auto">
          Accept an incoming ride request to view live navigation, passenger details, and trip
          controls.
        </p>
        <Link href="/driver/requests">
          <Button variant="accent" size="md" className="font-bold">
            View Ride Requests
          </Button>
        </Link>
      </Card>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
      <div className="lg:col-span-7 space-y-4">
        <Card className="rounded-3xl border-gray-200 overflow-hidden shadow-lg p-0">
          <div className="p-4 bg-white border-b border-gray-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-[#B9F227] animate-pulse" />
              <span className="text-xs font-bold uppercase tracking-wider text-black">
                Driver Navigation HUD
              </span>
            </div>
            <Badge variant="accent">{ride.status}</Badge>
          </div>

          <LiveMap
            pickupCoords={[ride.pickupLatitude || 12.9719, ride.pickupLongitude || 77.6412]}
            dropoffCoords={[ride.dropoffLatitude || 12.9352, ride.dropoffLongitude || 77.6245]}
            className="h-[280px] sm:h-[400px] lg:h-[520px] w-full"
          />
        </Card>
      </div>

      <div className="lg:col-span-5 space-y-6">
        <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 space-y-6 bg-white shadow-xl">
          <div className="flex items-center justify-between pb-4 border-b border-gray-100">
            <div>
              <span className="text-xs font-mono text-gray-500 font-bold">
                {ride.id.slice(0, 8)}
              </span>
              <h2 className="text-xl font-black text-[#111111]">
                {ride.rider?.name || "Passenger"}
              </h2>
            </div>
            <div className="text-right">
              <div className="text-xs text-gray-500">Net Take-Home</div>
              <div className="text-xl font-black text-emerald-700">
                ₹{ride.driverEarning || 0}
              </div>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-2xl bg-[#F5F6F7] flex items-start gap-2">
              <MapPin className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-bold text-gray-700">Pickup:</span>
                <p className="text-gray-900 font-semibold">{ride.pickupAddress}</p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-[#F5F6F7] flex items-start gap-2">
              <MapPin className="w-4 h-4 text-red-500 mt-0.5 flex-shrink-0" />
              <div>
                <span className="font-bold text-gray-700">Destination:</span>
                <p className="text-gray-900 font-semibold">{ride.dropoffAddress}</p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <Button
              variant="outline"
              size="md"
              onClick={() => toast.info("Rider phone: " + (ride.rider?.phone || "N/A"))}
              className="w-full text-xs"
            >
              <Phone className="w-4 h-4 mr-1.5" />
              Rider Contact
            </Button>
            <Button
              variant="outline"
              size="md"
              onClick={() => setShowChat(!showChat)}
              className="w-full text-xs"
            >
              <MessageSquare className="w-4 h-4 mr-1.5" />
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
                  placeholder="Message passenger..."
                  className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-gray-200 bg-white outline-none"
                />
                <Button type="submit" variant="accent" size="sm">
                  <Send className="w-3.5 h-3.5" />
                </Button>
              </form>
            </div>
          )}

          <div className="space-y-4 pt-2 border-t border-gray-100">
            {ride.status === RideStatus.DRIVER_ASSIGNED && (
              <Button
                onClick={() => handleTransition(RideStatus.DRIVER_ARRIVING)}
                variant="accent"
                size="lg"
                className="w-full font-bold shadow-md"
              >
                Start Driving to Pickup
              </Button>
            )}

            {ride.status === RideStatus.DRIVER_ARRIVING && (
              <Button
                onClick={() => handleTransition(RideStatus.DRIVER_ARRIVED)}
                variant="accent"
                size="lg"
                className="w-full font-bold shadow-md"
              >
                Mark Arrived at Pickup
              </Button>
            )}

            {ride.status === RideStatus.DRIVER_ARRIVED && (
              <div className="space-y-3">
                <label className="text-xs font-bold text-gray-700 uppercase">
                  Enter 4-Digit Rider Start PIN
                </label>
                <input
                  type="text"
                  maxLength={4}
                  placeholder="4-digit PIN from rider"
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, ""))}
                  className="w-full text-center text-2xl font-black p-3 rounded-2xl border-2 border-black tracking-widest outline-none"
                />
                <Button
                  onClick={() => handleTransition(RideStatus.TRIP_STARTED)}
                  variant="primary"
                  size="lg"
                  className="w-full font-bold"
                >
                  Verify PIN & Start Trip
                </Button>
              </div>
            )}

            {ride.status === RideStatus.TRIP_STARTED && (
              <Button
                onClick={() => handleTransition(RideStatus.TRIP_COMPLETED)}
                variant="accent"
                size="lg"
                className="w-full font-bold shadow-lg"
              >
                <CheckCircle2 className="w-5 h-5 mr-2" />
                Complete Trip & Credit ₹{ride.driverEarning || 0}
              </Button>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
