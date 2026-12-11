"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function AdminPaymentsPage() {
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadPayments = useCallback(async () => {
    try {
      const res = await apiClient.get("/admin/payments");
      setPayments(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load payments"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleTriggerRefund = async (paymentId: string, amount: number) => {
    try {
      await apiClient.post("/payments/refund", {
        paymentId,
        amount,
        reason: "Admin refund",
      });
      toast.success("Refund processed");
      loadPayments();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Refund failed"));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">
          Payment Gateways & Refunds
        </h1>
        <p className="text-xs text-gray-500">All transactions recorded in the database</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-gray-500">Loading payments...</div>
        ) : payments.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-500">
            No transactions recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase">
                  <th className="py-3 px-4">Transaction</th>
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Amount</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Refund Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="py-3.5 px-4 font-mono font-bold text-gray-900">
                      {p.id.slice(0, 8)}
                    </td>
                    <td className="py-3.5 px-4 text-gray-700">
                      {p.user?.name || p.user?.phone || "—"}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-gray-500">{p.method}</td>
                    <td className="py-3.5 px-4 font-bold text-gray-900">₹{p.amount}</td>
                    <td className="py-3.5 px-4">
                      <Badge variant={p.status === "REFUNDED" ? "warning" : "success"}>
                        {p.status}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      {p.status === "CAPTURED" && (
                        <Button
                          onClick={() => handleTriggerRefund(p.id, p.amount)}
                          variant="outline"
                          size="sm"
                          className="text-xs text-red-600 hover:bg-red-50"
                        >
                          <RotateCcw className="w-3.5 h-3.5 mr-1" />
                          Issue Refund
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
