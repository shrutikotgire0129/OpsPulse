"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Building2, Save } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import { useCurrentOrganization, useUpdateCurrentOrganization } from "@/hooks/use-organization-management";
import { useAuth } from "@/lib/auth-context";

function SettingsContent() {
  const { selectedOrganization, refreshSession } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;
  const canManage = selectedOrganization?.role === "OWNER" || selectedOrganization?.role === "ADMIN";
  const query = useCurrentOrganization(organizationId);
  const update = useUpdateCurrentOrganization(organizationId);
  const [name, setName] = useState(query.data?.name ?? "");
  const [currencyCode, setCurrencyCode] = useState(query.data?.currencyCode ?? "");
  const [timezone, setTimezone] = useState("");
  const [formOrganizationId, setFormOrganizationId] = useState<string | null>(null);

  if (query.data && formOrganizationId !== query.data.id) {
    setName(query.data.name);
    setCurrencyCode(query.data.currencyCode);
    setTimezone(query.data.timezone);
    setFormOrganizationId(query.data.id);
  }
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");


  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    setErrorMessage("");
    try {
      await update.mutateAsync({ name, currencyCode, timezone });
      await refreshSession();
      setMessage("Organization settings updated successfully.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to update organization settings.");
    }
  }

  if (!canManage) {
    return <section className="rounded-xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-semibold text-amber-900">Access restricted</h2><p className="mt-1 text-sm text-amber-800">Only organization owners and administrators can manage organization settings.</p></section>;
  }

  if (query.isPending || query.isError) {
    return <DataFetchState status={query.isPending ? "loading" : "error"} variant="standard" loadingMessage="Loading organization settings..." errorTitle="Unable to load settings" errorMessage="The organization settings could not be retrieved. Please try again." errorIcon={<AlertCircle size={22} />} onRetry={() => void query.refetch()} />;
  }

  const organization = query.data;

  return (
    <div className="space-y-6">
      <div><h1 className="text-2xl font-bold tracking-tight text-slate-900">Organization settings</h1><p className="mt-1 text-sm text-slate-500">Manage your organization profile and regional preferences.</p></div>
      <form onSubmit={handleSubmit} className="max-w-3xl space-y-6 rounded-xl border border-border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#F1ECFA] text-[#7955C8]"><Building2 size={20} /></div>
          <div><h2 className="font-semibold text-slate-900">Organization profile</h2><p className="text-sm text-slate-500">Update the details used across your workspace.</p></div>
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium text-slate-700 sm:col-span-2">Organization name<input required minLength={2} maxLength={120} value={name} onChange={(event) => setName(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15" /></label>
          <label className="space-y-2 text-sm font-medium text-slate-700">Currency code<input required maxLength={3} minLength={3} value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} placeholder="USD" className="h-10 w-full rounded-lg border border-slate-200 px-3 uppercase outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15" /><span className="block text-xs font-normal text-slate-400">Three-letter ISO currency code.</span></label>
          <label className="space-y-2 text-sm font-medium text-slate-700">Timezone<input required maxLength={100} value={timezone} onChange={(event) => setTimezone(event.target.value)} placeholder="Asia/Kolkata" className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15" /><span className="block text-xs font-normal text-slate-400">Use an IANA timezone, such as Asia/Kolkata.</span></label>
        </div>
        <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
          <div className="space-y-1"><p className="text-sm font-medium text-slate-700">Organization slug</p><p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">{organization.slug}</p><p className="text-xs text-slate-400">Protected identifier; cannot be changed here.</p></div>
          <div className="space-y-1"><p className="text-sm font-medium text-slate-700">Organization status</p><p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">{organization.status}</p><p className="text-xs text-slate-400">Managed by the platform.</p></div>
        </div>
        {message && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{message}</p>}
        {errorMessage && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{errorMessage}</p>}
        <div className="flex justify-end border-t border-slate-100 pt-5"><button type="submit" disabled={update.isPending || !name.trim() || currencyCode.length !== 3 || !timezone.trim()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"><Save size={16} />{update.isPending ? "Saving..." : "Save changes"}</button></div>
      </form>
    </div>
  );
}

export default function SettingsPage() {
  return <AppShell><SettingsContent key="organization-settings" /></AppShell>;
}
