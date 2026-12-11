"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function AdminDriversPage() {
  const [drivers, setDrivers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadDrivers = useCallback(async () => {
    try {
      const res = await apiClient.get("/admin/drivers");
      setDrivers(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load drivers"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const handleApprove = async (id: string) => {
    try {
      await apiClient.post(`/admin/drivers/${id}/approve`);
      toast.success("Driver approved");
      loadDrivers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to approve driver"));
    }
  };

  const handleReject = async (id: string) => {
    try {
      await apiClient.post(`/admin/drivers/${id}/reject`);
      toast.error("Driver rejected");
      loadDrivers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to reject driver"));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Driver Fleet & Approvals</h1>
        <p className="text-xs text-gray-500">Registered drivers and KYC statuses from database</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-gray-500">Loading drivers...</div>
        ) : drivers.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-500">No drivers registered yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase">
                  <th className="py-3 px-4">Driver</th>
                  <th className="py-3 px-4">Vehicle & Plate</th>
                  <th className="py-3 px-4">Rating & Trips</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {drivers.map((d) => {
                  const v = d.vehicles?.[0];
                  return (
                    <tr key={d.id} className="hover:bg-gray-50">
                      <td className="py-3.5 px-4 font-bold text-gray-900">
                        {d.user?.name || "Unnamed Driver"}
                        <div className="text-[11px] font-normal text-gray-400">{d.user?.phone}</div>
                      </td>
                      <td className="py-3.5 px-4 text-gray-700">
                        {v ? `${v.category} (${v.make} ${v.model})` : "Not registered"}
                        <div className="text-[11px] font-mono text-gray-500 font-bold">
                          {v?.plateNumber || "—"}
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        {d.totalRides > 0 ? (
                          <span className="font-bold text-amber-600 flex items-center gap-1">
                            <Star className="w-3.5 h-3.5 fill-current" />
                            {d.avgRating} ({d.totalRides} trips)
                          </span>
                        ) : (
                          <span className="text-gray-400">0 trips</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4">
                        <Badge
                          variant={
                            d.status === "APPROVED"
                              ? "success"
                              : d.status === "PENDING"
                              ? "warning"
                              : "danger"
                          }
                        >
                          {d.status}
                        </Badge>
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        {d.status === "PENDING" ? (
                          <div className="flex justify-end gap-2">
                            <Button
                              onClick={() => handleApprove(d.id)}
                              variant="accent"
                              size="sm"
                              className="font-bold text-xs"
                            >
                              Approve
                            </Button>
                            <Button
                              onClick={() => handleReject(d.id)}
                              variant="outline"
                              size="sm"
                              className="text-xs text-red-600"
                            >
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-gray-400">{d.availability}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
