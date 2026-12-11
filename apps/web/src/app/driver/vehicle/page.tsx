"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Car } from "lucide-react";
import { toast } from "sonner";
import { VehicleCategory } from "@getryde/shared";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverVehiclePage() {
  const [category, setCategory] = useState<VehicleCategory>(VehicleCategory.AUTO);
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [plateNumber, setPlateNumber] = useState("");
  const [color, setColor] = useState("");
  const [existingVehicle, setExistingVehicle] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);

  const loadVehicle = useCallback(async () => {
    try {
      const res = await apiClient.get("/driver/vehicle");
      const v = res.data?.data;
      if (v) {
        setExistingVehicle(v);
        setCategory(v.category);
        setMake(v.make);
        setModel(v.model);
        setYear(String(v.year));
        setPlateNumber(v.plateNumber);
        setColor(v.color);
      }
    } catch {}
  }, []);

  useEffect(() => {
    loadVehicle();
  }, [loadVehicle]);

  const handleSaveVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!make.trim() || !model.trim() || !plateNumber.trim() || !color.trim() || !year.trim()) {
      toast.error("Please fill in all vehicle fields");
      return;
    }

    setIsSaving(true);
    try {
      const res = await apiClient.post("/driver/vehicle", {
        category,
        make: make.trim(),
        model: model.trim(),
        year: Number(year),
        color: color.trim(),
        plateNumber: plateNumber.trim().toUpperCase(),
      });
      setExistingVehicle(res.data?.data || null);
      toast.success("Vehicle information saved!");
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to save vehicle"));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Vehicle Details</h1>
        <p className="text-xs text-gray-500">Register your vehicle before going online</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 sm:p-8 bg-white space-y-6">
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#111111] text-[#B9F227] flex items-center justify-center font-bold">
              <Car className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-base text-[#111111]">
                {existingVehicle ? existingVehicle.plateNumber : "No vehicle registered yet"}
              </h3>
              <p className="text-xs text-gray-500">
                {existingVehicle
                  ? `${existingVehicle.make} ${existingVehicle.model} (${existingVehicle.year})`
                  : "Enter your vehicle details below"}
              </p>
            </div>
          </div>
          <Badge variant={existingVehicle ? "success" : "warning"}>
            {existingVehicle ? existingVehicle.status : "REQUIRED"}
          </Badge>
        </div>

        <form onSubmit={handleSaveVehicle} className="space-y-4">
          <div>
            <label className="text-xs font-bold text-gray-700 uppercase">Vehicle Category</label>
            <div className="grid grid-cols-3 gap-2 mt-1">
              {[
                { id: VehicleCategory.BIKE, label: "Bike (1 Seater)" },
                { id: VehicleCategory.AUTO, label: "Auto (3 Seater)" },
                { id: VehicleCategory.CAR, label: "Car (4 Seater)" },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setCategory(v.id)}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    category === v.id
                      ? "border-black bg-[#111111] text-white"
                      : "border-gray-200 bg-white text-gray-700"
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="Make / Manufacturer"
              placeholder="e.g. Bajaj, Honda, Maruti"
              value={make}
              onChange={(e) => setMake(e.target.value)}
            />
            <Input
              label="Model"
              placeholder="e.g. RE Compact, Dzire"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Input
              label="Manufacturing Year"
              type="number"
              placeholder="2024"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            />
            <Input
              label="Color"
              placeholder="e.g. White, Yellow"
              value={color}
              onChange={(e) => setColor(e.target.value)}
            />
            <Input
              label="Registration Plate"
              placeholder="e.g. DL-01-AA-1234"
              value={plateNumber}
              onChange={(e) => setPlateNumber(e.target.value)}
            />
          </div>

          <div className="pt-2">
            <Button
              type="submit"
              variant="accent"
              size="lg"
              className="w-full font-bold"
              isLoading={isSaving}
            >
              {existingVehicle ? "Update Vehicle Information" : "Save Vehicle"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
