"use client";

import React, { useState, useEffect, useCallback } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";
import { UserStatus } from "@getryde/shared";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    try {
      const res = await apiClient.get("/admin/users");
      setUsers(res.data?.data || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load users"));
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleToggleStatus = async (id: string, current: string) => {
    const nextStatus =
      current === UserStatus.ACTIVE ? UserStatus.SUSPENDED : UserStatus.ACTIVE;
    try {
      await apiClient.patch(`/admin/users/${id}/status`, { status: nextStatus });
      toast.info(`User status updated to ${nextStatus}`);
      loadUsers();
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Status update failed"));
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-black text-[#111111]">Users Management</h1>
        <p className="text-xs text-gray-500">Registered user accounts from database</p>
      </div>

      <Card className="rounded-3xl border-gray-200 p-6 bg-white space-y-4">
        {isLoading ? (
          <div className="py-10 text-center text-xs text-gray-500">Loading users...</div>
        ) : users.length === 0 ? (
          <div className="py-10 text-center text-xs text-gray-500">No registered users yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400 font-bold uppercase">
                  <th className="py-3 px-4">User</th>
                  <th className="py-3 px-4">Contact</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-gray-50">
                    <td className="py-3.5 px-4 font-bold text-gray-900">
                      {u.name || "Unnamed"}
                      <div className="text-[11px] font-normal text-gray-400 font-mono">
                        {u.id.slice(0, 8)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-gray-600">
                      {u.phone}
                      <div className="text-[11px] text-gray-400">{u.email || "—"}</div>
                    </td>
                    <td className="py-3.5 px-4 font-semibold text-gray-800">{u.role}</td>
                    <td className="py-3.5 px-4">
                      <Badge variant={u.status === "ACTIVE" ? "success" : "danger"}>
                        {u.status}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <Button
                        onClick={() => handleToggleStatus(u.id, u.status)}
                        variant="outline"
                        size="sm"
                        className="text-xs"
                      >
                        {u.status === "ACTIVE" ? "Suspend" : "Activate"}
                      </Button>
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
