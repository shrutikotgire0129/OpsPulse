"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Copy, Mail, RefreshCw, Shield, UserMinus, Users, X } from "lucide-react";

import { AppShell } from "@/components/layout/app-shell";
import { DataFetchState } from "@/components/shared/data-fetch-state";
import { useDialogAccessibility } from "@/hooks/use-dialog-accessibility";
import {
  useCreateOrganizationInvitation,
  useOrganizationInvitations,
  useOrganizationMembers,
  useRemoveOrganizationMember,
  useRevokeOrganizationInvitation,
  useUpdateOrganizationMemberRole,
  type OrganizationRole,
} from "@/hooks/use-organization-management";
import { useAuth } from "@/lib/auth-context";

type AssignableRole = Exclude<OrganizationRole, "OWNER">;

const assignableRoles: AssignableRole[] = ["ADMIN", "MANAGER", "ANALYST", "MEMBER"];

function MembersContent() {
  const router = useRouter();
  const { user, selectedOrganization, refreshSession } = useAuth();
  const organizationId = selectedOrganization?.id ?? null;
  const actorRole = selectedOrganization?.role;
  const canManage = actorRole === "OWNER" || actorRole === "ADMIN";

  const membersQuery = useOrganizationMembers(organizationId);
  const invitationsQuery = useOrganizationInvitations(organizationId);
  const updateRole = useUpdateOrganizationMemberRole(organizationId);
  const removeMember = useRemoveOrganizationMember(organizationId);
  const createInvitation = useCreateOrganizationInvitation(organizationId);
  const revokeInvitation = useRevokeOrganizationInvitation(organizationId);

  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<AssignableRole>("MEMBER");
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [createdToken, setCreatedToken] = useState("");
  const [notice, setNotice] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [memberToRemove, setMemberToRemove] = useState<{ id: string; name: string } | null>(null);
  const removeMemberDialogRef = useDialogAccessibility<HTMLElement>({
    onClose: () => setMemberToRemove(null),
    canClose: !removeMember.isPending,
    enabled: memberToRemove !== null,
  });

  function clearFeedback() {
    setNotice("");
    setErrorMessage("");
  }

  async function handleRoleChange(membershipId: string, role: AssignableRole) {
    clearFeedback();
    try {
      await updateRole.mutateAsync({ membershipId, role });
      setNotice("Member role updated.");
      if (membersQuery.data?.find((member) => member.id === membershipId)?.user.id === user?.id) {
        await refreshSession();
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to update member role.");
      await membersQuery.refetch();
    }
  }

  async function handleRemoveMember() {
    if (!memberToRemove) return;
    clearFeedback();
    const removedId = memberToRemove.id;
    const isRemovingSelf =
      membersQuery.data?.find((member) => member.id === removedId)?.user.id === user?.id;

    try {
      await removeMember.mutateAsync(removedId);
      setMemberToRemove(null);
      setNotice("Organization membership removed.");
      await refreshSession();
      if (isRemovingSelf) {
        router.replace("/");
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to remove organization membership.");
    }
  }

  async function handleCreateInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    clearFeedback();
    setCreatedToken("");
    try {
      const result = await createInvitation.mutateAsync({ email, role: inviteRole, expiresInDays });
      setCreatedToken(result.token);
      setEmail("");
      setNotice("Invitation created. Copy its token now; it will not be shown again.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to create invitation.");
    }
  }

  async function handleCopyToken() {
    try {
      await navigator.clipboard.writeText(createdToken);
      setNotice("Invitation token copied.");
    } catch {
      setErrorMessage("Clipboard access failed. Select and copy the token manually.");
    }
  }

  async function handleRevokeInvitation(invitationId: string) {
    clearFeedback();
    try {
      await revokeInvitation.mutateAsync(invitationId);
      setNotice("Invitation revoked.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Unable to revoke invitation.");
    }
  }

  if (!canManage) {
    return <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8"><section className="rounded-xl border border-amber-200 bg-amber-50 p-5"><h2 className="font-semibold text-amber-900">Access restricted</h2><p className="mt-1 text-sm text-amber-800">Only organization owners and administrators can manage members and invitations.</p></section></main>;
  }

  if (membersQuery.isPending || membersQuery.isError) {
    return <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8"><DataFetchState status={membersQuery.isPending ? "loading" : "error"} variant="standard" loadingMessage="Loading organization members..." errorTitle="Unable to load members" errorMessage="The member list could not be retrieved. Please try again." errorIcon={<AlertCircle size={22} />} onRetry={() => void membersQuery.refetch()} /></main>;
  }

  const members = membersQuery.data;

  return (
    <main className="mx-auto max-w-[1600px] space-y-7 px-5 py-7 sm:px-8 sm:py-8">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">Members</h1>
        <p className="mt-1 text-sm text-slate-500">Manage organization access, roles, and invitations.</p>
      </div>

      {(notice || errorMessage) && (
        <div role={errorMessage ? "alert" : "status"} className={`rounded-lg p-3 text-sm ${errorMessage ? "bg-rose-50 text-rose-800" : "bg-emerald-50 text-emerald-800"}`}>
          {errorMessage || notice}
        </div>
      )}

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="flex items-center justify-between border-b border-slate-100 p-5">
          <div className="flex items-center gap-3"><Users className="text-[#7955C8]" size={20} /><div><h2 className="font-semibold text-slate-900">Organization members</h2><p className="text-sm text-slate-500">{members.length} member{members.length === 1 ? "" : "s"}</p></div></div>
          <button type="button" onClick={() => void membersQuery.refetch()} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Refresh members"><RefreshCw size={17} /></button>
        </div>
        <div className="divide-y divide-slate-100">
          {members.map((member) => {
            const isOwner = member.role === "OWNER";
            const isSelf = member.user.id === user?.id;
            const canEdit = !isOwner || actorRole === "OWNER";
            return (
              <div key={member.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2"><p className="font-medium text-slate-900">{member.user.name}</p>{isSelf && <span className="rounded-full bg-[#F1ECFA] px-2 py-0.5 text-xs font-medium text-[#7955C8]">You</span>}{isOwner && <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700"><Shield size={12} />Owner</span>}</div>
                  <p className="mt-1 text-sm text-slate-500">{member.user.email}</p>
                  <p className="mt-1 text-xs text-slate-400">Account: {member.user.status.toLowerCase()}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor={`role-${member.id}`}>Role for {member.user.name}</label>
                  <select id={`role-${member.id}`} value={member.role} disabled={!canEdit || updateRole.isPending} onChange={(event) => void handleRoleChange(member.id, event.target.value as AssignableRole)} className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700 outline-none focus:border-[#7955C8] disabled:bg-slate-50 disabled:text-slate-400">
                    {isOwner && <option value="OWNER">OWNER</option>}
                    {assignableRoles.map((role) => <option key={role} value={role}>{role}</option>)}
                  </select>
                  {!isOwner && (
                    <button type="button" onClick={() => setMemberToRemove({ id: member.id, name: member.user.name })} disabled={removeMember.isPending} className="inline-flex h-9 items-center gap-2 rounded-lg border border-rose-200 px-3 text-sm font-medium text-rose-700 transition hover:bg-rose-50 disabled:opacity-50"><UserMinus size={15} />Remove</button>
                  )}
                </div>
              </div>
            );
          })}
          {members.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No organization members found.</p>}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-white p-5 shadow-sm">
        <div className="mb-5 flex items-center gap-3"><Mail className="text-[#7955C8]" size={20} /><div><h2 className="font-semibold text-slate-900">Invite a member</h2><p className="text-sm text-slate-500">Create a single-use invitation for an email address.</p></div></div>
        <form onSubmit={handleCreateInvitation} className="grid gap-4 sm:grid-cols-2">
          <label className="space-y-2 text-sm font-medium text-slate-700 sm:col-span-2">Email address<input type="email" required maxLength={320} value={email} onChange={(event) => setEmail(event.target.value)} placeholder="colleague@example.com" className="h-10 w-full rounded-lg border border-slate-200 px-3 outline-none focus:border-[#7955C8] focus:ring-2 focus:ring-[#7955C8]/15" /></label>
          <label className="space-y-2 text-sm font-medium text-slate-700">Role<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value as AssignableRole)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 outline-none focus:border-[#7955C8]">{assignableRoles.map((role) => <option key={role} value={role}>{role}</option>)}</select></label>
          <label className="space-y-2 text-sm font-medium text-slate-700">Expires in<select value={expiresInDays} onChange={(event) => setExpiresInDays(Number(event.target.value))} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 outline-none focus:border-[#7955C8]">{[1, 3, 7, 14, 30].map((days) => <option key={days} value={days}>{days} days</option>)}</select></label>
          <div className="sm:col-span-2"><button type="submit" disabled={createInvitation.isPending || !email.trim()} className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#7955C8] px-4 text-sm font-semibold text-white hover:bg-[#6247AA] disabled:opacity-50">{createInvitation.isPending ? "Creating..." : "Create invitation"}</button></div>
        </form>
        {createdToken && <div className="mt-5 space-y-3 rounded-lg border border-violet-200 bg-violet-50 p-4"><p className="text-sm font-semibold text-violet-900">One-time invitation token</p><p className="break-all rounded bg-white p-3 font-mono text-xs text-slate-700">{createdToken}</p><button type="button" onClick={() => void handleCopyToken()} className="inline-flex h-9 items-center gap-2 rounded-lg border border-violet-200 bg-white px-3 text-sm font-medium text-violet-800 hover:bg-violet-100"><Copy size={15} />Copy token</button><p className="text-xs text-violet-800">Share this token securely with the invited person. No email has been sent.</p></div>}
      </section>

      <section className="overflow-hidden rounded-xl border border-border bg-white shadow-sm">
        <div className="border-b border-slate-100 p-5"><h2 className="font-semibold text-slate-900">Invitations</h2><p className="mt-1 text-sm text-slate-500">Pending and historical invitations for this organization.</p></div>
        {invitationsQuery.isPending || invitationsQuery.isError ? (
          <DataFetchState status={invitationsQuery.isPending ? "loading" : "error"} variant="compact" loadingMessage="Loading invitations..." errorTitle="Unable to load invitations" errorMessage="The invitation list could not be retrieved." errorIcon={<AlertCircle size={20} />} onRetry={() => void invitationsQuery.refetch()} />
        ) : (
          <div className="divide-y divide-slate-100">
            {invitationsQuery.data.map((invitation) => (
              <div key={invitation.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
                <div><p className="font-medium text-slate-900">{invitation.email}</p><p className="mt-1 text-xs text-slate-500">{invitation.role} — Expires {new Date(invitation.expiresAt).toLocaleDateString()}</p></div>
                <div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-medium ${invitation.status === "PENDING" ? "bg-amber-50 text-amber-700" : invitation.status === "ACCEPTED" ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{invitation.status}</span>{invitation.status === "PENDING" && <button type="button" onClick={() => void handleRevokeInvitation(invitation.id)} disabled={revokeInvitation.isPending} className="text-sm font-medium text-rose-700 hover:text-rose-900 disabled:opacity-50">Revoke</button>}</div>
              </div>
            ))}
            {invitationsQuery.data.length === 0 && <p className="p-8 text-center text-sm text-slate-500">No invitations yet.</p>}
          </div>
        )}
      </section>

      {memberToRemove && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 p-4" onMouseDown={(event) => { if (event.target === event.currentTarget && !removeMember.isPending) setMemberToRemove(null); }}>
          <section ref={removeMemberDialogRef} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="remove-member-title" className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between"><div><h2 id="remove-member-title" className="text-lg font-semibold text-slate-900">Remove organization member?</h2><p className="mt-2 text-sm text-slate-600">This removes {memberToRemove.name} from this organization only. Their global OpsPulse account will remain intact.</p></div><button type="button" aria-label="Close dialog" disabled={removeMember.isPending} onClick={() => setMemberToRemove(null)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"><X size={18} /></button></div>
            <div className="mt-6 flex justify-end gap-3"><button type="button" disabled={removeMember.isPending} onClick={() => setMemberToRemove(null)} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700">Cancel</button><button type="button" disabled={removeMember.isPending} onClick={() => void handleRemoveMember()} className="h-10 rounded-lg bg-rose-600 px-4 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-50">{removeMember.isPending ? "Removing..." : "Remove member"}</button></div>
          </section>
        </div>
      )}
    </main>
  );
}

export default function MembersPage() {
  return <AppShell><MembersContent /></AppShell>;
}
