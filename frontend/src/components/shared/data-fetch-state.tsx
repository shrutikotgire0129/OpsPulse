"use client";

import type { ReactNode } from "react";
import { LoaderCircle, RefreshCw } from "lucide-react";

type DataFetchStateProps = {
  status: "loading" | "error";
  variant: "standard" | "compact" | "inventory";
  loadingMessage: string;
  errorTitle: string;
  errorMessage: string;
  errorCode?: string;
  errorIcon: ReactNode;
  onRetry: () => void;
};

export function DataFetchState({
  status,
  variant,
  loadingMessage,
  errorTitle,
  errorMessage,
  errorCode,
  errorIcon,
  onRetry,
}: DataFetchStateProps) {
  if (status === "loading") {
    if (variant === "compact") {
      return (
        <div className="flex min-h-64 items-center justify-center gap-2 text-sm text-slate-500">
          <LoaderCircle size={18} className="animate-spin" />
          {loadingMessage}
        </div>
      );
    }

    return (
      <div
        className={`flex ${
          variant === "inventory" ? "min-h-[320px]" : "min-h-64"
        } flex-col items-center justify-center gap-3 ${
          variant === "inventory" ? "" : "px-5 text-center"
        }`}
      >
        <RefreshCw className="h-6 w-6 animate-spin text-[#7955C8]" />
        <p className="text-sm text-slate-500">{loadingMessage}</p>
      </div>
    );
  }

  if (variant === "compact") {
    return (
      <div className="flex min-h-64 flex-col items-center justify-center px-5 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          {errorIcon}
        </div>
        <h3 className="mt-3 text-sm font-semibold text-slate-900">
          {errorTitle}
        </h3>
        <p className="mt-1 max-w-md text-sm text-slate-500">{errorMessage}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex h-9 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <RefreshCw size={14} />
          Try again
        </button>
      </div>
    );
  }

  if (variant === "inventory") {
    return (
      <div className="flex min-h-[320px] flex-col items-center justify-center px-5 text-center">
        <div className="flex size-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          {errorIcon}
        </div>
        <h2 className="mt-4 text-base font-semibold text-slate-900">
          {errorTitle}
        </h2>
        <p className="mt-1 max-w-md text-sm text-slate-500">{errorMessage}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-5 inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-medium text-white transition hover:bg-[#6247AA]"
        >
          <RefreshCw className="h-4 w-4" />
          Try again
        </button>
      </div>
    );
  }

  return (
    <div className="flex min-h-64 flex-col items-center justify-center gap-3 px-5 text-center">
      <div className="rounded-full bg-red-50 p-3 text-red-600">{errorIcon}</div>
      <div>
        <h3 className="font-medium text-slate-900">{errorTitle}</h3>
        <p className="mt-1 max-w-md text-sm text-slate-500">{errorMessage}</p>
        {errorCode && (
          <p className="mt-1 text-xs text-slate-400">Error code: {errorCode}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex h-9 items-center gap-2 rounded-lg border border-border px-4 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
      >
        <RefreshCw className="h-4 w-4" />
        Try again
      </button>
    </div>
  );
}
