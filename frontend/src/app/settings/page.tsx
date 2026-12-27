"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, Building2, Save, UserRound } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import {
  useCurrentOrganization,
  useUpdateCurrentOrganization,
} from "@/hooks/use-organization-management";
import { useUpdateProfile } from "@/hooks/use-profile";
import { useAuth } from "@/lib/auth-context";

function SettingsContent() {
  const { user, selectedOrganization, refreshSession } = useAuth();

  const organizationId = selectedOrganization?.id ?? null;
  const canManage =
    selectedOrganization?.role === "OWNER" ||
    selectedOrganization?.role === "ADMIN";

  const query = useCurrentOrganization(
    canManage ? organizationId : null,
  );
  const organizationUpdate = useUpdateCurrentOrganization(
    canManage ? organizationId : null,
  );
  const profileUpdate = useUpdateProfile();

  const [profileName, setProfileName] = useState(user?.name ?? "");
  const [previousUser, setPreviousUser] = useState({ id: user?.id, name: user?.name });
  const [organizationName, setOrganizationName] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [timezone, setTimezone] = useState("");

  const [formOrganizationId, setFormOrganizationId] = useState<string | null>(
    null,
  );

  const [profileMessage, setProfileMessage] = useState("");
  const [profileError, setProfileError] = useState("");
  const [organizationMessage, setOrganizationMessage] = useState("");
  const [organizationError, setOrganizationError] = useState("");

  if (previousUser.id !== user?.id || previousUser.name !== user?.name) {
    setPreviousUser({ id: user?.id, name: user?.name });
    setProfileName(user?.name ?? "");
  }

  if (query.data && formOrganizationId !== query.data.id) {
    setOrganizationName(query.data.name);
    setCurrencyCode(query.data.currencyCode);
    setTimezone(query.data.timezone);
    setFormOrganizationId(query.data.id);
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProfileMessage("");
    setProfileError("");

    try {
      await profileUpdate.mutateAsync({ name: profileName.trim() });
      await refreshSession();
      setProfileMessage("Personal account name updated successfully.");
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to update your personal account.",
      );
    }
  }

  async function handleOrganizationSubmit(
    event: FormEvent<HTMLFormElement>,
  ) {
    event.preventDefault();
    setOrganizationMessage("");
    setOrganizationError("");

    try {
      await organizationUpdate.mutateAsync({
        name: organizationName.trim(),
        currencyCode,
        timezone: timezone.trim(),
      });

      await refreshSession();
      setOrganizationMessage("Organization settings updated successfully.");
    } catch (error) {
      setOrganizationError(
        error instanceof Error
          ? error.message
          : "Unable to update organization settings.",
      );
    }
  }

  const organization = query.data;

  return (
    <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Settings
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Manage your personal account and organization preferences.
        </p>
      </div>

      <section className="max-w-3xl space-y-6 rounded-xl border border-border bg-white p-6 shadow-sm">
        <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-[#F1ECFA] text-[#7955C8]">
            <UserRound size={20} />
          </div>
          <div>
            <h2 className="font-semibold text-slate-900">Personal account</h2>
            <p className="text-sm text-slate-500">
              Manage the name associated with your account.
            </p>
          </div>
        </div>

        <form onSubmit={handleProfileSubmit} className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="space-y-2 text-sm font-medium text-slate-700">
              Full name
              <input
                required
                minLength={2}
                maxLength={100}
                value={profileName}
                onChange={(event) => setProfileName(event.target.value)}
                autoComplete="name"
                className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
              />
            </label>

            <label className="space-y-2 text-sm font-medium text-slate-700">
              Email address
              <input
                type="email"
                value={user?.email ?? ""}
                readOnly
                aria-readonly="true"
                className="h-10 w-full cursor-not-allowed rounded-lg border border-slate-200 bg-slate-50 px-3 text-slate-500 outline-none"
              />
              <span className="block text-xs font-normal text-slate-400">
                Email address cannot be changed here.
              </span>
            </label>
          </div>

          {profileMessage && (
            <p
              role="status"
              className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
            >
              {profileMessage}
            </p>
          )}

          {profileError && (
            <p
              role="alert"
              className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800"
            >
              {profileError}
            </p>
          )}

          <div className="flex justify-end border-t border-slate-100 pt-5">
            <button
              type="submit"
              disabled={
                profileUpdate.isPending ||
                profileName.trim().length < 2 ||
                profileName.trim().length > 100 ||
                profileName.trim() === user?.name
              }
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save size={16} />
              {profileUpdate.isPending ? "Saving..." : "Save personal details"}
            </button>
          </div>
        </form>
      </section>

      {canManage ? (
        query.isPending || query.isError ? (
          <DataFetchState
            status={query.isPending ? "loading" : "error"}
            variant="standard"
            loadingMessage="Loading organization settings..."
            errorTitle="Unable to load settings"
            errorMessage="The organization settings could not be retrieved. Please try again."
            errorIcon={<AlertCircle size={22} />}
            onRetry={() => void query.refetch()}
          />
        ) : organization ? (
          <form
            onSubmit={handleOrganizationSubmit}
            className="max-w-3xl space-y-6 rounded-xl border border-border bg-white p-6 shadow-sm"
          >
            <div className="flex items-center gap-3 border-b border-slate-100 pb-5">
              <div className="flex size-10 items-center justify-center rounded-xl bg-[#F1ECFA] text-[#7955C8]">
                <Building2 size={20} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">
                  Organization profile
                </h2>
                <p className="text-sm text-slate-500">
                  Update the details used across your workspace.
                </p>
              </div>
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <label className="space-y-2 text-sm font-medium text-slate-700 sm:col-span-2">
                Organization name
                <input
                  required
                  minLength={2}
                  maxLength={120}
                  value={organizationName}
                  onChange={(event) =>
                    setOrganizationName(event.target.value)
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
                />
              </label>

              <label className="space-y-2 text-sm font-medium text-slate-700">
                Currency code
                <input
                  required
                  minLength={3}
                  maxLength={3}
                  value={currencyCode}
                  onChange={(event) =>
                    setCurrencyCode(event.target.value.toUpperCase())
                  }
                  placeholder="USD"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 uppercase outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
                />
                <span className="block text-xs font-normal text-slate-400">
                  Three-letter ISO currency code.
                </span>
              </label>

              <label className="space-y-2 text-sm font-medium text-slate-700">
                Timezone
                <input
                  required
                  maxLength={100}
                  value={timezone}
                  onChange={(event) => setTimezone(event.target.value)}
                  placeholder="Asia/Kolkata"
                  className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15"
                />
                <span className="block text-xs font-normal text-slate-400">
                  Use an IANA timezone, such as Asia/Kolkata.
                </span>
              </label>
            </div>

            <div className="grid gap-4 border-t border-slate-100 pt-5 sm:grid-cols-2">
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-700">
                  Organization slug
                </p>
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
                  {organization.slug}
                </p>
                <p className="text-xs text-slate-400">
                  Protected identifier; cannot be changed here.
                </p>
              </div>

              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-700">
                  Organization status
                </p>
                <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-500">
                  {organization.status}
                </p>
                <p className="text-xs text-slate-400">
                  Managed by the platform.
                </p>
              </div>
            </div>

            {organizationMessage && (
              <p
                role="status"
                className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800"
              >
                {organizationMessage}
              </p>
            )}

            {organizationError && (
              <p
                role="alert"
                className="rounded-lg bg-rose-50 p-3 text-sm text-rose-800"
              >
                {organizationError}
              </p>
            )}

            <div className="flex justify-end border-t border-slate-100 pt-5">
              <button
                type="submit"
                disabled={
                  organizationUpdate.isPending ||
                  organizationName.trim().length < 2 ||
                  currencyCode.length !== 3 ||
                  !timezone.trim()
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white transition hover:bg-[#6247AA] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <Save size={16} />
                {organizationUpdate.isPending
                  ? "Saving..."
                  : "Save organization settings"}
              </button>
            </div>
          </form>
        ) : null
      ) : (
        <section className="max-w-3xl rounded-xl border border-slate-200 bg-slate-50 p-5">
          <h2 className="font-semibold text-slate-800">
            Organization settings
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Only organization owners and administrators can manage organization
            profile and regional preferences.
          </p>
        </section>
      )}
    </main>
  );
}

export default function SettingsPage() {
  return (
    <AppShell>
      <SettingsContent />
    </AppShell>
  );
}
