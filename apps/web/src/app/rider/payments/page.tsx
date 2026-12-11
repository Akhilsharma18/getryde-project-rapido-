"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Wallet, Plus, ArrowUpRight, ArrowDownLeft, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function RiderPaymentsPage() {
  const [walletBalance, setWalletBalance] = useState(0);
  const [payments, setPayments] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadPayments = useCallback(async () => {
    try {
      const res = await apiClient.get("/rider/payments");
      setWalletBalance(res.data?.data?.walletBalance ?? 0);
      setPayments(res.data?.data?.payments || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load payments"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPayments();
  }, [loadPayments]);

  const handleTopup = async () => {
    try {
      await apiClient.post("/rider/wallet/topup", { amount: 500 });
      toast.success("₹500 added to your GETRYDE wallet");
      loadPayments();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Wallet top-up failed"));
    }
  };

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Payments & Wallet</h1>
        <p className="text-xs text-gray-500">
          Manage your wallet balance and inspect your personal transaction history
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-6">
          <Card className="rounded-3xl border-2 border-[#111111] bg-[#111111] text-white p-6 sm:p-8 space-y-6 shadow-xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Wallet className="w-5 h-5 text-[#B9F227]" />
                <span className="text-xs font-bold text-gray-300 uppercase tracking-wider">
                  GETRYDE Balance
                </span>
              </div>
              <Badge variant="accent">1-Tap Pay</Badge>
            </div>

            <div>
              <div className="text-4xl font-black text-white">₹{walletBalance.toFixed(2)}</div>
              <p className="text-xs text-gray-400 mt-1">
                Ready for automated checkout on your rides
              </p>
            </div>

            <Button
              onClick={handleTopup}
              variant="accent"
              size="md"
              className="w-full font-bold shadow-md"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add ₹500 to Wallet
            </Button>
          </Card>

          <Card className="rounded-3xl border-gray-200 p-6 space-y-4">
            <h3 className="text-sm font-bold text-[#111111] uppercase tracking-wide">
              Supported Payment Methods
            </h3>
            <div className="space-y-3 text-xs">
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F6F7]">
                <span className="font-semibold text-black">Unified Payments Interface (UPI)</span>
                <span className="text-emerald-700 font-bold">Zero Fee</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F6F7]">
                <span className="font-semibold text-black">Cards (RuPay, Visa, Mastercard)</span>
                <span className="text-emerald-700 font-bold">Encrypted</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F6F7]">
                <span className="font-semibold text-black">Direct Cash to Driver</span>
                <span className="text-gray-500">Supported</span>
              </div>
            </div>
            <div className="pt-2 flex items-center gap-2 text-xs text-gray-500">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              <span>Transactions are linked strictly to your authenticated account</span>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7 space-y-4">
          <h3 className="text-lg font-bold text-[#111111]">Transaction History</h3>

          {isLoading ? (
            <Card className="rounded-2xl p-8 text-center text-xs text-gray-500">
              Loading transactions...
            </Card>
          ) : payments.length === 0 ? (
            <Card className="rounded-2xl p-10 text-center space-y-2 bg-white">
              <p className="text-sm font-bold text-[#111111]">No transactions yet</p>
              <p className="text-xs text-gray-500">
                Ride payments and wallet top-ups on your account will appear here.
              </p>
            </Card>
          ) : (
            <div className="space-y-3">
              {payments.map((tx) => {
                const isTopup = tx.metadata?.type === "WALLET_TOPUP" || tx.status === "REFUNDED";
                const desc =
                  tx.metadata?.description ||
                  (tx.ride
                    ? `${tx.ride.vehicleCategory} Ride: ${tx.ride.pickupAddress} → ${tx.ride.dropoffAddress}`
                    : "Ride Payment");

                return (
                  <Card key={tx.id} className="rounded-2xl border-gray-200 p-5 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold ${
                          isTopup ? "bg-emerald-100 text-emerald-800" : "bg-gray-100 text-gray-800"
                        }`}
                      >
                        {isTopup ? (
                          <ArrowDownLeft className="w-5 h-5 text-emerald-600" />
                        ) : (
                          <ArrowUpRight className="w-5 h-5 text-gray-700" />
                        )}
                      </div>
                      <div>
                        <div className="text-sm font-bold text-[#111111]">{desc}</div>
                        <div className="text-xs text-gray-500">
                          {new Date(tx.createdAt).toLocaleString()} • {tx.method}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div
                        className={`text-base font-black ${
                          isTopup ? "text-emerald-600" : "text-[#111111]"
                        }`}
                      >
                        {isTopup ? `+₹${tx.amount}` : `-₹${tx.amount}`}
                      </div>
                      <Badge
                        variant={tx.status === "REFUNDED" ? "warning" : "success"}
                        className="text-[10px]"
                      >
                        {tx.status}
                      </Badge>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
