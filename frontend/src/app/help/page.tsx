"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  ChevronDown,
  CircleHelp,
  LifeBuoy,
  Search,
} from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";

const FAQ_CATEGORIES = [
  "All topics",
  "Orders",
  "Inventory",
  "Payments",
  "Organization",
  "Account",
] as const;

type FaqCategory = (typeof FAQ_CATEGORIES)[number];

const FAQS: {
  id: string;
  category: Exclude<FaqCategory, "All topics">;
  question: string;
  answer: string;
  keywords: string[];
}[] = [
  {
    id: "orders-create",
    category: "Orders",
    question: "How do I create and manage orders?",
    answer:
      "Open Orders from the sidebar to view and manage your organization's orders. Use the available order actions to update an order's lifecycle status. Order status changes are validated by the server, so an invalid transition may be rejected.",
    keywords: ["create", "status", "lifecycle", "manage", "update"],
  },
  {
    id: "orders-search",
    category: "Orders",
    question: "How can I find a particular order?",
    answer:
      "Use the Orders page to locate and inspect orders. You can also open global search from the header or press Ctrl+K (or Command+K on macOS) to search across supported business records.",
    keywords: ["find", "search", "global search", "order number"],
  },
  {
    id: "inventory-stock",
    category: "Inventory",
    question: "How do I adjust inventory stock?",
    answer:
      "Open Inventory from the sidebar and select the relevant inventory item. Use the available stock adjustment workflow to record a change. Inventory adjustments support idempotency, helping prevent accidental duplicate processing when a request is retried.",
    keywords: ["stock", "quantity", "adjustment", "warehouse", "duplicate"],
  },
  {
    id: "inventory-products",
    category: "Inventory",
    question: "What is the relationship between products and inventory?",
    answer:
      "Products represent the items your organization sells. Inventory tracks stock quantities and stock adjustments for those items. Review the Products and Inventory sections together when investigating a stock discrepancy.",
    keywords: ["products", "stock", "quantity", "items"],
  },
  {
    id: "payments-create",
    category: "Payments",
    question: "How are payments created and processed?",
    answer:
      "Open Payments to review payment records and their provider status. OpsPulse currently integrates Razorpay in test mode. A payment is not marked successful merely because a payment request was created; the provider event must be verified.",
    keywords: ["razorpay", "provider", "checkout", "payment status"],
  },
  {
    id: "payments-refunds",
    category: "Payments",
    question: "How do I request a refund?",
    answer:
      "Open Payments, locate the relevant payment, and use the refund workflow when your role has permission. Refunds are tracked separately from the original payment, and their processing status can be reviewed from the payment details.",
    keywords: ["refund", "money", "payment", "reverse"],
  },
  {
    id: "organization-members",
    category: "Organization",
    question: "How do I manage organization members?",
    answer:
      "Organization owners and administrators can open Members to review membership and manage invitations. Available actions depend on your organization role and permissions.",
    keywords: ["members", "users", "invite", "invitation", "roles"],
  },
  {
    id: "organization-settings",
    category: "Organization",
    question: "Who can change organization settings?",
    answer:
      "Organization settings are restricted to owners and administrators. If you cannot access the Settings page, ask an organization owner or administrator to review your role.",
    keywords: ["settings", "owner", "admin", "permissions", "access"],
  },
  {
    id: "account-access",
    category: "Account",
    question: "Why can't I access a particular section?",
    answer:
      "OpsPulse uses role-based permissions. Some sections and management actions are restricted to specific roles. Confirm that you have selected the correct organization and contact its owner or administrator if you need additional access.",
    keywords: ["permission", "forbidden", "role", "access", "organization"],
  },
  {
    id: "account-notifications",
    category: "Account",
    question: "Where can I find notifications?",
    answer:
      "Use the notification control in the application header to review available notifications. Notification availability depends on the events and features enabled for your organization.",
    keywords: ["bell", "notification", "alerts", "updates"],
  },
  {
    id: "account-support",
    category: "Account",
    question: "How do I report a problem?",
    answer:
      "Open Support from the sidebar and submit a ticket with a descriptive subject and a detailed explanation. You can track your tickets and reply to the support conversation from the same section.",
    keywords: ["help", "issue", "problem", "ticket", "contact support"],
  },
];

export default function HelpPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<FaqCategory>("All topics");

  const filteredFaqs = useMemo(() => {
    const normalizedSearch = search.trim().toLowerCase();

    return FAQS.filter((faq) => {
      const matchesCategory =
        category === "All topics" || faq.category === category;

      const searchableText = [
        faq.question,
        faq.answer,
        faq.category,
        ...faq.keywords,
      ]
        .join(" ")
        .toLowerCase();

      return (
        matchesCategory &&
        (!normalizedSearch || searchableText.includes(normalizedSearch))
      );
    });
  }, [search, category]);

  const groupedFaqs = useMemo(
    () =>
      FAQ_CATEGORIES.filter((item) => item !== "All topics").map((item) => ({
        category: item,
        faqs: filteredFaqs.filter((faq) => faq.category === item),
      })).filter((group) => group.faqs.length > 0),
    [filteredFaqs],
  );

  return (
    <AppShell>
      <main className="mx-auto max-w-6xl space-y-7 px-4 py-7 sm:px-6 lg:px-8">
        <section className="overflow-hidden rounded-2xl border border-[#E8E0F5] bg-gradient-to-br from-[#F7F3FC] via-white to-[#F1ECFA] px-6 py-9 sm:px-9 sm:py-11">
          <div className="mx-auto max-w-2xl text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-[#E9DFF8] text-[#7955C8]">
              <BookOpen size={23} />
            </div>
            <p className="mt-4 text-xs font-semibold uppercase tracking-[0.16em] text-[#7955C8]">
              OpsPulse Help Center
            </p>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              How can we help you?
            </h1>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Find answers to common questions about managing your business
              with OpsPulse.
            </p>

            <div className="relative mt-6">
              <Search
                size={19}
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <label htmlFor="help-search" className="sr-only">
                Search help articles
              </label>
              <input
                id="help-search"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search orders, inventory, payments..."
                className="h-12 w-full rounded-xl border border-slate-200 bg-white pl-11 pr-4 text-sm text-slate-700 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/10"
              />
            </div>
          </div>
        </section>

        <section aria-label="Help categories" className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {FAQ_CATEGORIES.map((item) => {
              const selected = category === item;

              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setCategory(item)}
                  aria-pressed={selected}
                  className={`rounded-full border px-4 py-2 text-xs font-semibold transition-colors ${
                    selected
                      ? "border-[#7955C8] bg-[#7955C8] text-white"
                      : "border-slate-200 bg-white text-slate-600 hover:border-[#CBBBE8] hover:bg-[#F8F5FC]"
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Frequently asked questions
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                {filteredFaqs.length} {filteredFaqs.length === 1 ? "answer" : "answers"} found
              </p>
            </div>
            <CircleHelp size={21} className="text-[#7955C8]" />
          </div>

          {groupedFaqs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white px-5 py-12 text-center">
              <Search size={25} className="mx-auto text-slate-300" />
              <h3 className="mt-3 text-sm font-semibold text-slate-800">
                No matching help articles
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Try another search term or choose a different category.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setCategory("All topics");
                }}
                className="mt-4 text-sm font-semibold text-[#7955C8] hover:text-[#6247AA]"
              >
                Clear filters
              </button>
            </div>
          ) : (
            groupedFaqs.map((group) => (
              <section key={group.category} className="space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-400">
                  {group.category}
                </h3>
                <div className="overflow-hidden rounded-xl border border-border bg-white">
                  {group.faqs.map((faq) => (
                    <details
                      key={faq.id}
                      className="group border-b border-slate-100 last:border-0"
                    >
                      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left text-sm font-semibold text-slate-800 outline-none transition-colors hover:bg-slate-50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7955C8] [&::-webkit-details-marker]:hidden">
                        <span>{faq.question}</span>
                        <ChevronDown
                          size={17}
                          className="shrink-0 text-slate-400 transition-transform group-open:rotate-180"
                        />
                      </summary>
                      <div className="px-5 pb-5 pr-10 text-sm leading-6 text-slate-600">
                        {faq.answer}
                      </div>
                    </details>
                  ))}
                </div>
              </section>
            ))
          )}
        </section>

        <section className="flex flex-col gap-5 rounded-xl border border-[#E8E0F5] bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-4">
            <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-[#F1ECFA] text-[#7955C8]">
              <LifeBuoy size={22} />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Still need help?
              </h2>
              <p className="mt-1 max-w-lg text-sm leading-6 text-slate-500">
                Our support workflow lets you submit a request, follow its
                status, and continue the conversation.
              </p>
            </div>
          </div>
          <Link
            href="/support"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-[#7955C8] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#6247AA]"
          >
            Contact support
            <ArrowRight size={16} />
          </Link>
        </section>
      </main>
    </AppShell>
  );
}
