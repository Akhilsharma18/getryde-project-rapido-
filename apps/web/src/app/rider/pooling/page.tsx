"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, ArrowRight, Plus } from "lucide-react";
import { toast } from "sonner";
import { VehicleCategory } from "@getryde/shared";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function RiderPoolingPage() {
  const [pools, setPools] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [pickupAddress, setPickupAddress] = useState("");
  const [dropoffAddress, setDropoffAddress] = useState("");
  const [category, setCategory] = useState<VehicleCategory>(VehicleCategory.CAR);

  const loadPools = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await apiClient.get("/pooling/search");
      setPools(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load ride pools"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPools();
  }, [loadPools]);

  const handleJoinPool = async (id: string) => {
    try {
      await apiClient.post(`/pooling/${id}/join`);
      toast.success("Joined pool successfully!");
      loadPools();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Could not join pool"));
    }
  };

  const handleCreatePool = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pickupAddress.trim() || !dropoffAddress.trim()) {
      toast.error("Please enter pickup and drop-off addresses");
      return;
    }
    try {
      await apiClient.post("/pooling/create", {
        pickupAddress: pickupAddress.trim(),
        dropoffAddress: dropoffAddress.trim(),
        vehicleCategory: category,
      });
      toast.success("New ride pool created!");
      setPickupAddress("");
      setDropoffAddress("");
      setShowCreate(false);
      loadPools();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to create pool"));
    }
  };

  return (
    <div className="space-y-8">
      <div className="bg-[#111111] text-white p-8 rounded-3xl relative overflow-hidden flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <Badge variant="accent">Smart Corridor Match</Badge>
          <h1 className="text-3xl font-black tracking-tight">Smart Ride Pooling</h1>
          <p className="text-gray-400 text-sm max-w-xl">
            Match with commuters traveling along your exact route and save up to 30% on fares.
          </p>
        </div>
        <Button
          onClick={() => setShowCreate(!showCreate)}
          variant="accent"
          size="lg"
          className="font-bold flex-shrink-0"
        >
          <Plus className="w-4 h-4 mr-2" />
          {showCreate ? "Close Form" : "Create Pool"}
        </Button>
      </div>

      {showCreate && (
        <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
          <h3 className="text-base font-bold text-[#111111]">Start a New Shared Pool</h3>
          <form onSubmit={handleCreatePool} className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <input
              type="text"
              placeholder="Pickup Address"
              value={pickupAddress}
              onChange={(e) => setPickupAddress(e.target.value)}
              className="p-2.5 text-sm rounded-xl border border-gray-200 outline-none"
            />
            <input
              type="text"
              placeholder="Destination Address"
              value={dropoffAddress}
              onChange={(e) => setDropoffAddress(e.target.value)}
              className="p-2.5 text-sm rounded-xl border border-gray-200 outline-none"
            />
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as VehicleCategory)}
              className="p-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none"
            >
              <option value={VehicleCategory.CAR}>Car Pool</option>
              <option value={VehicleCategory.AUTO}>Auto Pool</option>
            </select>
            <Button type="submit" variant="accent" size="md" className="font-bold">
              Launch Pool
            </Button>
          </form>
        </Card>
      )}

      <div className="space-y-4">
        <h2 className="text-xl font-bold text-[#111111]">Open Shared Corridors</h2>

        {isLoading ? (
          <Card className="rounded-3xl p-10 text-center text-sm text-gray-500">
            Checking active pools...
          </Card>
        ) : pools.length === 0 ? (
          <Card className="rounded-3xl border-gray-200 p-12 text-center bg-white space-y-3">
            <Users className="w-8 h-8 text-gray-400 mx-auto" />
            <h3 className="text-base font-bold text-[#111111]">
              No active ride pools available yet
            </h3>
            <p className="text-xs text-gray-500">
              Click &quot;Create Pool&quot; above to open a new shared corridor ride.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {pools.map((pool) => (
              <Card
                key={pool.poolingGroupId}
                className="rounded-3xl border-2 border-gray-200 hover:border-gray-300 bg-white p-6 flex flex-col justify-between transition-all"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-gray-500">
                      {pool.poolingGroupId.slice(0, 8)}
                    </span>
                    <Badge variant="accent">{pool.vehicleCategory}</Badge>
                  </div>

                  <div>
                    <h3 className="font-bold text-base text-[#111111] leading-snug">
                      {pool.corridorName}
                    </h3>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-[#F5F6F7] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Seats Open:</span>
                      <strong className="text-emerald-700">
                        {pool.seatsLeft} of {pool.maxCapacity} seats left
                      </strong>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-gray-500">Max Detour Time:</span>
                      <strong className="text-gray-900">+{pool.estimatedDetourMinutes} mins max</strong>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2">
                    <div>
                      <div className="text-xs text-gray-400 line-through">
                        ₹{pool.standardSoloFare} solo
                      </div>
                      <div className="text-2xl font-black text-[#111111]">
                        ₹{pool.pooledFareShare}
                      </div>
                    </div>
                    <Badge variant="success">Save ₹{pool.savings}</Badge>
                  </div>
                </div>

                <div className="pt-6">
                  <Button
                    onClick={() => handleJoinPool(pool.poolingGroupId)}
                    variant="primary"
                    size="md"
                    className="w-full font-bold"
                  >
                    Join This Pool
                    <ArrowRight className="w-4 h-4 ml-2" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
