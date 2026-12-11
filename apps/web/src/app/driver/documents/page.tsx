"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { FileText, UploadCloud } from "lucide-react";
import { toast } from "sonner";
import { DocumentType } from "@getryde/shared";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

export default function DriverDocumentsPage() {
  const [docs, setDocs] = useState<any[]>([]);
  const [docType, setDocType] = useState<DocumentType>(DocumentType.DRIVING_LICENSE);
  const [fileName, setFileName] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const loadDocs = useCallback(async () => {
    try {
      const res = await apiClient.get("/driver/documents");
      setDocs(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load documents"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDocs();
  }, [loadDocs]);

  const handleSubmitDoc = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fileName.trim()) {
      toast.error("Please select or enter document file reference");
      return;
    }

    try {
      await apiClient.post("/driver/documents", {
        type: docType,
        fileName: fileName.trim(),
      });
      toast.success("Document submitted for verification!");
      setFileName("");
      loadDocs();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to submit document"));
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">KYC & Driver Documents</h1>
        <p className="text-xs text-gray-500">Submit your driving license, registration, and insurance</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        <h3 className="text-sm font-bold text-[#111111]">Submit KYC Document</h3>
        <form onSubmit={handleSubmitDoc} className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as DocumentType)}
            className="p-2.5 text-sm rounded-xl border border-gray-200 bg-white outline-none"
          >
            <option value={DocumentType.DRIVING_LICENSE}>Driving License</option>
            <option value={DocumentType.VEHICLE_REGISTRATION}>Vehicle Registration (RC)</option>
            <option value={DocumentType.INSURANCE}>Commercial Insurance</option>
            <option value={DocumentType.IDENTITY_PROOF}>Government ID Proof</option>
          </select>
          <input
            type="text"
            placeholder="Document number or file name"
            value={fileName}
            onChange={(e) => setFileName(e.target.value)}
            className="p-2.5 text-sm rounded-xl border border-gray-200 outline-none"
          />
          <Button type="submit" variant="accent" size="md" className="font-bold">
            <UploadCloud className="w-4 h-4 mr-1.5" />
            Submit Document
          </Button>
        </form>
      </Card>

      <div className="space-y-4">
        {isLoading ? (
          <Card className="rounded-2xl p-8 text-center text-xs text-gray-500">
            Loading documents...
          </Card>
        ) : docs.length === 0 ? (
          <Card className="rounded-2xl p-10 text-center bg-white space-y-2">
            <h3 className="text-base font-bold text-[#111111]">No KYC documents uploaded yet</h3>
            <p className="text-xs text-gray-500">
              Submit your Driving License and Vehicle Registration above to begin verification.
            </p>
          </Card>
        ) : (
          docs.map((doc) => (
            <Card key={doc.id} className="rounded-2xl border-gray-200 p-6 bg-white space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#F5F6F7] flex items-center justify-center">
                    <FileText className="w-5 h-5 text-gray-700" />
                  </div>
                  <div>
                    <h4 className="font-bold text-sm text-[#111111]">{doc.type}</h4>
                    <p className="text-xs text-gray-500">
                      {doc.fileName} • Uploaded {new Date(doc.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>

                <Badge
                  variant={
                    doc.status === "APPROVED"
                      ? "success"
                      : doc.status === "REJECTED"
                      ? "danger"
                      : "warning"
                  }
                >
                  {doc.status}
                </Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
