"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import { Button } from "@/components/ui/button";
import { useAuthStore } from "@/store/auth-store";
import { UserRole } from "@getryde/shared";
import { Menu, X, ArrowRight, User, LogOut } from "lucide-react";

export const Navbar: React.FC = () => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const { user, isAuthenticated, logout } = useAuthStore();

  const dashboardHref =
    user?.role === UserRole.DRIVER
      ? "/driver/dashboard"
      : user?.role === UserRole.ADMIN || user?.role === UserRole.SUPER_ADMIN
      ? "/admin/dashboard"
      : "/rider/dashboard";

  const navLinks = [
    { label: "Home", href: "/" },
    { label: "About", href: "/about" },
    { label: "Safety", href: "/safety" },
    { label: "Drive with Us", href: user?.role === UserRole.DRIVER ? "/driver/dashboard" : "/register" },
    { label: "Contact", href: "/contact" },
  ];

  const handleLogout = () => {
    logout();
    setMobileMenuOpen(false);
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[#E5E7EB] bg-white/95 backdrop-blur supports-[backdrop-filter]:bg-white/80 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 sm:h-20 flex items-center justify-between">
        <div className="flex items-center gap-8">
          <Logo showTagline={false} />
          <nav className="hidden lg:flex items-center gap-6">
            {navLinks.map((link) => {
              const isActive = pathname === link.href;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className={`text-sm font-semibold transition-colors hover:text-[#111111] ${
                    isActive ? "text-[#111111] border-b-2 border-[#B9F227] pb-1" : "text-gray-600"
                  }`}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Desktop Buttons */}
        <div className="hidden md:flex items-center gap-3">
          {isAuthenticated && user ? (
            <>
              <Link href={dashboardHref}>
                <Button variant="accent" size="md" className="font-bold shadow-sm">
                  {user.name || user.phone} ({user.role})
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Button>
              </Link>
              <Button variant="ghost" size="md" onClick={handleLogout} className="text-red-600">
                <LogOut className="w-4 h-4 mr-1.5" />
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="md">
                  Log in
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="accent" size="md" className="group shadow-sm">
                  Sign Up
                  <ArrowRight className="w-4 h-4 ml-1 transition-transform group-hover:translate-x-1" />
                </Button>
              </Link>
            </>
          )}
        </div>

        {/* Mobile quick actions */}
        <div className="flex md:hidden items-center gap-2">
          <Link
            href={isAuthenticated && user ? dashboardHref : "/login"}
            className="p-2 rounded-xl text-gray-700 hover:bg-[#F5F6F7]"
          >
            <User className="w-5 h-5" />
          </Link>
          <button
            type="button"
            className="p-2 rounded-xl text-gray-700 hover:bg-[#F5F6F7]"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </div>

      {/* Mobile nav drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-[#E5E7EB] bg-white px-4 pt-3 pb-6 space-y-4 shadow-lg animate-in slide-in-from-top-2 duration-150">
          <div className="flex flex-col space-y-1">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                onClick={() => setMobileMenuOpen(false)}
                className="px-3.5 py-2.5 rounded-xl text-sm font-bold text-gray-700 hover:bg-[#F5F6F7] hover:text-[#111111]"
              >
                {link.label}
              </Link>
            ))}
          </div>
          <div className="pt-3 border-t border-[#E5E7EB] grid grid-cols-2 gap-2">
            {isAuthenticated && user ? (
              <>
                <Link href={dashboardHref} onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="accent" size="sm" className="w-full font-bold">
                    Dashboard
                  </Button>
                </Link>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleLogout}
                  className="w-full font-bold text-red-600"
                >
                  Sign Out
                </Button>
              </>
            ) : (
              <>
                <Link href="/login" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="outline" size="sm" className="w-full font-bold">
                    Log in
                  </Button>
                </Link>
                <Link href="/register" onClick={() => setMobileMenuOpen(false)}>
                  <Button variant="accent" size="sm" className="w-full font-bold">
                    Sign Up
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
