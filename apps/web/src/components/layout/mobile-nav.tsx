"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Car, Users, Bot, Compass, User } from "lucide-react";
import { useAuthStore } from "@/store/auth-store";
import { UserRole } from "@getryde/shared";

export const MobileNav: React.FC = () => {
  const pathname = usePathname();
  const { user, isAuthenticated } = useAuthStore();

  const navItems =
    isAuthenticated && user?.role === UserRole.DRIVER
      ? [
          { label: "Home", href: "/", icon: Home },
          { label: "Dashboard", href: "/driver/dashboard", icon: Compass },
          { label: "Requests", href: "/driver/requests", icon: Car },
          { label: "Active", href: "/driver/active-ride", icon: Users },
          { label: "Vehicle", href: "/driver/vehicle", icon: User },
        ]
      : [
          { label: "Home", href: "/", icon: Home },
          { label: "Book", href: isAuthenticated ? "/rider/book-ride" : "/login", icon: Car },
          { label: "Pooling", href: isAuthenticated ? "/rider/pooling" : "/login", icon: Users },
          { label: "AI Ride", href: isAuthenticated ? "/rider/assistant" : "/login", icon: Bot },
          { label: isAuthenticated ? "Account" : "Login", href: isAuthenticated ? "/rider/dashboard" : "/login", icon: User },
        ];

  return (
    <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur-md border-t border-[#E5E7EB] px-2 py-1.5 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
      <div className="flex items-center justify-around max-w-md mx-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.label}
              href={item.href}
              className={`flex flex-col items-center justify-center py-1 px-2.5 rounded-xl transition-all duration-200 active:scale-95 ${
                isActive ? "text-[#111111]" : "text-gray-500 hover:text-gray-800"
              }`}
            >
              <div
                className={`p-1 rounded-xl transition-colors ${
                  isActive ? "bg-[#B9F227] text-[#111111] shadow-sm" : ""
                }`}
              >
                <Icon className="w-5 h-5 stroke-[2.2]" />
              </div>
              <span
                className={`text-[10px] mt-0.5 tracking-tight ${
                  isActive ? "font-bold text-[#111111]" : "font-medium"
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
