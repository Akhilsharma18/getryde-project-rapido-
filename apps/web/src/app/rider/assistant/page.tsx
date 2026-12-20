"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Bot, Send, ArrowRight, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { apiClient, getApiErrorMessage } from "@/services/api-client";

interface Message {
  id: string;
  sender: "user" | "assistant";
  text: string;
  actionCard?: {
    type: "ESTIMATE" | "CONFIRM_BOOKING" | "HISTORY";
    data?: any;
  };
  createdAt?: string;
}

export default function RiderAssistantPage() {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<Message[]>([]);
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const res = await apiClient.get("/assistant/history");
      const rows: Message[] = res.data?.data || [];
      if (rows.length === 0) {
        setMessages([
          {
            id: "welcome",
            sender: "assistant",
            text: "Hello! I am your GETRYDE AI Assistant. Ask me about live platform fares for Bike, Auto, and Car, your own ride history, or Smart Pooling.",
          },
        ]);
      } else {
        setMessages(rows);
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err, "Failed to load assistant chat"));
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isTyping]);

  const handleSend = async (userText: string = input) => {
    const trimmed = userText.trim();
    if (!trimmed) return;

    const optimisticMsg: Message = {
      id: "u-" + Date.now(),
      sender: "user",
      text: trimmed,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => [...prev.filter((m) => m.id !== "welcome"), optimisticMsg]);
    setInput("");
    setIsTyping(true);

    try {
      const res = await apiClient.post("/assistant/chat", { query: trimmed }, { timeout: 30000 });
      const savedReply = res.data?.data;
      setMessages((prev) => [
        ...prev,
        savedReply || {
          id: "a-" + Date.now(),
          sender: "assistant",
          text: res.data?.reply || "Here is what I found.",
          actionCard: res.data?.actionCard,
          createdAt: new Date().toISOString(),
        },
      ]);
    } catch (err) {
      const msg = getApiErrorMessage(err, "Failed to reach assistant");
      toast.error(msg);
      setMessages((prev) => [
        ...prev,
        {
          id: "err-" + Date.now(),
          sender: "assistant",
          text: msg,
          createdAt: new Date().toISOString(),
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      await apiClient.delete("/assistant/history");
      loadHistory();
      toast.info("Chat history cleared");
    } catch {}
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#111111] flex items-center gap-2">
            <Bot className="w-8 h-8 text-[#B9F227] bg-[#111111] p-1.5 rounded-xl" />
            AI Ride Assistant
          </h1>
          <p className="text-xs text-gray-500">
            Connected to live pricing rules and your personal ride account
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="accent">Private Session</Badge>
          <Button variant="ghost" size="sm" onClick={handleClearHistory} className="text-xs text-gray-500">
            <Trash2 className="w-3.5 h-3.5 mr-1" />
            Clear
          </Button>
        </div>
      </div>

      <Card className="rounded-3xl border-gray-200 overflow-hidden shadow-xl bg-white flex flex-col h-[620px]">
        <div className="flex-1 p-6 overflow-y-auto space-y-4">
          {messages.map((m) => {
            const isUser = m.sender === "user";
            return (
              <div
                key={m.id}
                className={`flex gap-3 ${isUser ? "justify-end" : "justify-start"}`}
              >
                {!isUser && (
                  <div className="w-9 h-9 rounded-xl bg-[#111111] text-[#B9F227] flex items-center justify-center font-bold flex-shrink-0 text-xs">
                    AI
                  </div>
                )}
                <div
                  className={`max-w-lg rounded-2xl p-4 space-y-3 text-sm leading-relaxed ${
                    isUser
                      ? "bg-[#111111] text-white rounded-tr-none"
                      : "bg-[#F5F6F7] text-[#111111] rounded-tl-none border border-gray-200"
                  }`}
                >
                  <div className="whitespace-pre-line">{m.text}</div>

                  {m.actionCard && m.actionCard.type === "CONFIRM_BOOKING" && (
                    <Button
                      onClick={() => router.push("/rider/book-ride?vehicle=BIKE")}
                      variant="accent"
                      size="sm"
                      className="w-full font-bold"
                    >
                      Open Booking Console
                      <ArrowRight className="w-3.5 h-3.5 ml-1" />
                    </Button>
                  )}

                  {m.actionCard && m.actionCard.type === "ESTIMATE" && (
                    <Button
                      onClick={() => router.push("/rider/book-ride?vehicle=BIKE")}
                      variant="primary"
                      size="sm"
                      className="text-xs"
                    >
                      Continue to Booking
                    </Button>
                  )}

                  {m.createdAt && (
                    <div
                      className={`text-[10px] ${
                        isUser ? "text-gray-400 text-right" : "text-gray-500"
                      }`}
                    >
                      {new Date(m.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isTyping && (
            <div className="flex gap-3 justify-start">
              <div className="w-9 h-9 rounded-xl bg-[#111111] text-[#B9F227] flex items-center justify-center font-bold text-xs">
                AI
              </div>
              <div className="bg-[#F5F6F7] rounded-2xl rounded-tl-none p-4 text-xs text-gray-500">
                Checking your account and live pricing...
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        <div className="px-6 py-2 border-t border-gray-100 flex gap-2 overflow-x-auto bg-gray-50/50">
          {[
            "Compare Bike, Auto, and Car fares",
            "How does Smart Pooling save me money?",
            "Show my last trip details",
            "Help me book a ride",
          ].map((prompt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleSend(prompt)}
              className="text-xs font-semibold px-3 py-1.5 rounded-full bg-white border border-gray-200 hover:border-black text-gray-700 whitespace-nowrap transition-colors"
            >
              {prompt}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-gray-200 bg-white">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex items-center gap-3"
          >
            <input
              type="text"
              placeholder="Ask about fares, pooling, or your ride history..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1 px-4 py-3 rounded-2xl border border-gray-200 text-sm focus:border-black focus:ring-2 focus:ring-[#B9F227]/40 outline-none"
            />
            <Button type="submit" variant="accent" size="md" className="font-bold px-5">
              <Send className="w-4 h-4" />
            </Button>
          </form>
        </div>
      </Card>
    </div>
  );
}
