import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import type { Express } from "express";
import test from "node:test";

import { app } from "../src/app.js";
import { env } from "../src/config/env.js";
import { prisma } from "../src/lib/prisma.js";
import {
  generateSessionToken,
  hashSessionToken,
  SESSION_COOKIE_NAME,
} from "../src/modules/auth/session.js";

async function withServer(
  application: Express,
  callback: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const server = application.listen(0);

  await once(server, "listening");

  const address = server.address();

  if (!address || typeof address === "string") {
    throw new Error("Unable to determine test server address.");
  }

  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await callback(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => {
        if (error) reject(error);
        else resolve();
      });
    });
  }
}

test("Organization settings, member management and invitations API integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Organization API tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");

  const userIds: string[] = [];
  const organizationIds: string[] = [];
  const tokens = {
    owner: generateSessionToken(),
    admin: generateSessionToken(),
    member: generateSessionToken(),
    invitee: generateSessionToken(),
    outsider: generateSessionToken(),
  };

  const origin = new URL(env.FRONTEND_URL).origin;

  const cookie = (token: string) => `${SESSION_COOKIE_NAME}=${token}`;

  const jsonHeaders = (token?: string, organizationId?: string) => ({
    ...(token ? { Cookie: cookie(token) } : {}),
    ...(organizationId ? { "X-Organization-Id": organizationId } : {}),
    Origin: origin,
    "Content-Type": "application/json",
  });

  try {
    const [owner, admin, member, invitee, outsider] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Organization API Owner",
          email: `organization-owner-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Organization API Admin",
          email: `organization-admin-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Organization API Member",
          email: `organization-member-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Organization API Invitee",
          email: `organization-invitee-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Organization API Outsider",
          email: `organization-outsider-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
    ]);

    userIds.push(owner.id, admin.id, member.id, invitee.id, outsider.id);

    const organization = await prisma.organization.create({
      data: {
        name: "Organization API Test",
        slug: `organization-api-${uniqueId}`,
        currencyCode: "INR",
        timezone: "Asia/Kolkata",
      },
      select: { id: true },
    });

    organizationIds.push(organization.id);

    const outsiderOrganization = await prisma.organization.create({
      data: {
        name: "Organization API Outsider",
        slug: `organization-api-outsider-${uniqueId}`,
      },
      select: { id: true },
    });

    organizationIds.push(outsiderOrganization.id);

    const singleOwnerOrganization = await prisma.organization.create({
      data: {
        name: "Organization API Single Owner",
        slug: `organization-api-single-owner-${uniqueId}`,
      },
      select: { id: true },
    });

    organizationIds.push(singleOwnerOrganization.id);

    const memberships = await prisma.membership.createMany({
      data: [
        { userId: owner.id, organizationId: organization.id, role: "OWNER" },
        { userId: admin.id, organizationId: organization.id, role: "ADMIN" },
        { userId: member.id, organizationId: organization.id, role: "MEMBER" },
        {
          userId: outsider.id,
          organizationId: outsiderOrganization.id,
          role: "OWNER",
        },
        {
          userId: owner.id,
          organizationId: singleOwnerOrganization.id,
          role: "OWNER",
        },
      ],
    });

    assert.equal(memberships.count, 5);

    const memberRecords = await prisma.membership.findMany({
      where: { organizationId: organization.id },
      select: { id: true, userId: true, role: true },
    });

    const adminMembership = memberRecords.find(
      (membership) => membership.userId === admin.id,
    );

    const memberMembership = memberRecords.find(
      (membership) => membership.userId === member.id,
    );

    const ownerMembership = memberRecords.find(
      (membership) => membership.userId === owner.id,
    );

    assert.ok(adminMembership);
    assert.ok(memberMembership);
    assert.ok(ownerMembership);

    await prisma.session.createMany({
      data: [
        {
          userId: owner.id,
          tokenHash: hashSessionToken(tokens.owner),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: admin.id,
          tokenHash: hashSessionToken(tokens.admin),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: member.id,
          tokenHash: hashSessionToken(tokens.member),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: invitee.id,
          tokenHash: hashSessionToken(tokens.invitee),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: outsider.id,
          tokenHash: hashSessionToken(tokens.outsider),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ],
    });

    const organizationHeaders = (token: string) =>
      jsonHeaders(token, organization.id);

    const singleOwnerHeaders = organizationHeaders(tokens.owner);
    const singleOwnerContextHeaders = {
      ...jsonHeaders(tokens.owner, singleOwnerOrganization.id),
    };

    await withServer(app, async (baseUrl) => {
      await t.test(
        "requires authentication and organization context",
        async () => {
          const unauthenticated = await fetch(
            `${baseUrl}/api/v1/organizations/current`,
            { headers: jsonHeaders(undefined, organization.id) },
          );

          assert.equal(unauthenticated.status, 401);

          const missingContext = await fetch(
            `${baseUrl}/api/v1/organizations/current`,
            { headers: jsonHeaders(tokens.owner) },
          );

          assert.equal(missingContext.status, 401);
          const missingPayload = await missingContext.json();
          assert.equal(
            missingPayload.error.code,
            "ORGANIZATION_CONTEXT_REQUIRED",
          );
        },
      );

      await t.test(
        "OWNER reads and updates organization settings",
        async () => {
          const read = await fetch(`${baseUrl}/api/v1/organizations/current`, {
            headers: organizationHeaders(tokens.owner),
          });

          assert.equal(read.status, 200);

          const readPayload = await read.json();
          assert.equal(readPayload.data.id, organization.id);
          assert.equal(readPayload.data.name, "Organization API Test");

          const update = await fetch(
            `${baseUrl}/api/v1/organizations/current`,
            {
              method: "PATCH",
              headers: organizationHeaders(tokens.owner),
              body: JSON.stringify({
                name: "Updated Organization API Test",
                currencyCode: "usd",
                timezone: "Asia/Kolkata",
              }),
            },
          );

          assert.equal(update.status, 200);

          const updatePayload = await update.json();
          assert.equal(
            updatePayload.data.name,
            "Updated Organization API Test",
          );
          assert.equal(updatePayload.data.currencyCode, "USD");
          assert.equal(updatePayload.data.timezone, "Asia/Kolkata");
          assert.equal(updatePayload.data.slug, `organization-api-${uniqueId}`);
        },
      );

      await t.test(
        "rejects invalid and protected organization fields",
        async () => {
          for (const body of [
            {},
            { currencyCode: "US" },
            { timezone: "Invalid/Timezone" },
            { slug: "changed-slug" },
            { status: "SUSPENDED" },
          ]) {
            const response = await fetch(
              `${baseUrl}/api/v1/organizations/current`,
              {
                method: "PATCH",
                headers: organizationHeaders(tokens.owner),
                body: JSON.stringify(body),
              },
            );

            assert.equal(response.status, 400, JSON.stringify(body));
          }

          const stored = await prisma.organization.findUniqueOrThrow({
            where: { id: organization.id },
            select: { slug: true, status: true },
          });

          assert.equal(stored.slug, `organization-api-${uniqueId}`);
          assert.equal(stored.status, "ACTIVE");
        },
      );

      await t.test("ADMIN can manage settings and list members", async () => {
        const settings = await fetch(
          `${baseUrl}/api/v1/organizations/current`,
          { headers: organizationHeaders(tokens.admin) },
        );

        assert.equal(settings.status, 200);

        const members = await fetch(`${baseUrl}/api/v1/organizations/members`, {
          headers: organizationHeaders(tokens.admin),
        });

        assert.equal(members.status, 200);

        const payload = await members.json();
        assert.equal(payload.data.length, 3);
      });

      await t.test(
        "non-admin members cannot access management endpoints",
        async () => {
          const settings = await fetch(
            `${baseUrl}/api/v1/organizations/current`,
            { headers: organizationHeaders(tokens.member) },
          );

          assert.equal(settings.status, 403);

          const members = await fetch(
            `${baseUrl}/api/v1/organizations/members`,
            { headers: organizationHeaders(tokens.member) },
          );

          assert.equal(members.status, 403);
        },
      );

      await t.test("ADMIN cannot promote a member to OWNER", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/organizations/members/${memberMembership.id}`,
          {
            method: "PATCH",
            headers: organizationHeaders(tokens.admin),
            body: JSON.stringify({ role: "OWNER" }),
          },
        );

        assert.equal(response.status, 400);
      });

      await t.test("ADMIN cannot demote or remove an OWNER", async () => {
        const update = await fetch(
          `${baseUrl}/api/v1/organizations/members/${ownerMembership.id}`,
          {
            method: "PATCH",
            headers: organizationHeaders(tokens.admin),
            body: JSON.stringify({ role: "MEMBER" }),
          },
        );

        assert.equal(update.status, 403);

        const remove = await fetch(
          `${baseUrl}/api/v1/organizations/members/${ownerMembership.id}`,
          {
            method: "DELETE",
            headers: organizationHeaders(tokens.admin),
          },
        );

        assert.equal(remove.status, 403);
      });

      await t.test("prevents removal of the final OWNER", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/organizations/members/${
            (
              await prisma.membership.findUniqueOrThrow({
                where: {
                  userId_organizationId: {
                    userId: owner.id,
                    organizationId: singleOwnerOrganization.id,
                  },
                },
                select: { id: true },
              })
            ).id
          }`,
          {
            method: "DELETE",
            headers: singleOwnerContextHeaders,
          },
        );

        assert.equal(response.status, 409);

        const payload = await response.json();
        assert.equal(payload.error.code, "LAST_OWNER_REQUIRED");
      });

      await t.test(
        "OWNER can update and remove an ordinary membership",
        async () => {
          const update = await fetch(
            `${baseUrl}/api/v1/organizations/members/${memberMembership.id}`,
            {
              method: "PATCH",
              headers: organizationHeaders(tokens.owner),
              body: JSON.stringify({ role: "ANALYST" }),
            },
          );

          assert.equal(update.status, 200);

          const updatedPayload = await update.json();
          assert.equal(updatedPayload.data.role, "ANALYST");

          const remove = await fetch(
            `${baseUrl}/api/v1/organizations/members/${memberMembership.id}`,
            {
              method: "DELETE",
              headers: organizationHeaders(tokens.owner),
            },
          );

          assert.equal(remove.status, 200);

          const removed = await prisma.membership.findUnique({
            where: { id: memberMembership.id },
          });

          assert.equal(removed, null);

          const globalUser = await prisma.user.findUnique({
            where: { id: member.id },
          });

          assert.ok(globalUser);
        },
      );

      await t.test("organization isolation rejects an outsider", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/organizations/current`,
          { headers: organizationHeaders(tokens.outsider) },
        );

        assert.equal(response.status, 403);

        const payload = await response.json();
        assert.equal(payload.error.code, "ORGANIZATION_ACCESS_DENIED");
      });

      let existingInvitation: { id: string; token: string } | undefined;

      await t.test(
        "creates an invitation and stores only its token hash",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/organizations/invitations`,
            {
              method: "POST",
              headers: organizationHeaders(tokens.owner),
              body: JSON.stringify({
                email: `organization-invitee-${uniqueId}@example.com`,
                role: "ANALYST",
                expiresInDays: 7,
              }),
            },
          );

          assert.equal(response.status, 201);

          const payload = await response.json();
          assert.ok(payload.data.invitation.id);
          assert.equal(
            payload.data.invitation.email,
            `organization-invitee-${uniqueId}@example.com`,
          );
          assert.equal(payload.data.invitation.role, "ANALYST");
          assert.ok(payload.data.token);

          existingInvitation = {
            id: payload.data.invitation.id,
            token: payload.data.token,
          };

          const stored = await prisma.invitation.findUniqueOrThrow({
            where: { id: existingInvitation.id },
            select: { tokenHash: true },
          });

          assert.notEqual(stored.tokenHash, existingInvitation.token);
          assert.equal(stored.tokenHash.length, 64);
        },
      );

      await t.test(
        "lists invitations without exposing token hashes",
        async () => {
          assert.ok(existingInvitation);

          const response = await fetch(
            `${baseUrl}/api/v1/organizations/invitations`,
            { headers: organizationHeaders(tokens.owner) },
          );

          assert.equal(response.status, 200);

          const payload = await response.json();
          const invitation = payload.data.find(
            (item: { id: string }) => item.id === existingInvitation?.id,
          );

          assert.ok(invitation);
          assert.equal(Object.hasOwn(invitation, "token"), false);
          assert.equal(Object.hasOwn(invitation, "tokenHash"), false);
        },
      );

      await t.test("rejects duplicate active invitations", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/organizations/invitations`,
          {
            method: "POST",
            headers: organizationHeaders(tokens.owner),
            body: JSON.stringify({
              email: `organization-invitee-${uniqueId}@example.com`,
              role: "MEMBER",
            }),
          },
        );

        assert.equal(response.status, 409);

        const payload = await response.json();
        assert.equal(payload.error.code, "INVITATION_ALREADY_PENDING");
      });

      await t.test(
        "existing account accepts a matching invitation",
        async () => {
          assert.ok(existingInvitation);

          const response = await fetch(
            `${baseUrl}/api/v1/auth/invitations/accept`,
            {
              method: "POST",
              headers: jsonHeaders(tokens.invitee),
              body: JSON.stringify({ token: existingInvitation.token }),
            },
          );

          assert.equal(response.status, 200);

          const payload = await response.json();
          assert.equal(payload.data.role, "ANALYST");
          assert.equal(payload.data.organizationId, organization.id);

          const stored = await prisma.invitation.findUniqueOrThrow({
            where: { id: existingInvitation.id },
            select: { status: true, acceptedAt: true },
          });

          assert.equal(stored.status, "ACCEPTED");
          assert.ok(stored.acceptedAt);
        },
      );

      await t.test("an accepted invitation cannot be reused", async () => {
        assert.ok(existingInvitation);

        const response = await fetch(
          `${baseUrl}/api/v1/auth/invitations/accept`,
          {
            method: "POST",
            headers: jsonHeaders(tokens.invitee),
            body: JSON.stringify({ token: existingInvitation.token }),
          },
        );

        assert.equal(response.status, 404);

        const payload = await response.json();
        assert.equal(payload.error.code, "INVITATION_INVALID");
      });

      let newAccountInvitation: { id: string; token: string } | undefined;

      await t.test("creates an invitation for a new account", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/organizations/invitations`,
          {
            method: "POST",
            headers: organizationHeaders(tokens.owner),
            body: JSON.stringify({
              email: `organization-new-user-${uniqueId}@example.com`,
              role: "MANAGER",
            }),
          },
        );

        assert.equal(response.status, 201);

        const payload = await response.json();

        newAccountInvitation = {
          id: payload.data.invitation.id,
          token: payload.data.token,
        };
      });

      await t.test(
        "new account registration accepts invitation without creating an organization",
        async () => {
          assert.ok(newAccountInvitation);

          const response = await fetch(
            `${baseUrl}/api/v1/auth/invitations/register`,
            {
              method: "POST",
              headers: jsonHeaders(),
              body: JSON.stringify({
                token: newAccountInvitation.token,
                name: "Organization API New User",
                password: "OpsPulse-Invitation-Password-2026!",
              }),
            },
          );

          assert.equal(response.status, 201);

          const payload = await response.json();
          assert.equal(
            payload.data.user.email,
            `organization-new-user-${uniqueId}@example.com`,
          );
          assert.equal(payload.data.organizations.length, 1);
          assert.equal(payload.data.organizations[0].id, organization.id);
          assert.equal(payload.data.organizations[0].role, "MANAGER");

          const setCookie = response.headers.get("set-cookie") ?? "";
          assert.ok(setCookie.includes(`${SESSION_COOKIE_NAME}=`));

          userIds.push(payload.data.user.id);

          const membership = await prisma.membership.findUnique({
            where: {
              userId_organizationId: {
                userId: payload.data.user.id,
                organizationId: organization.id,
              },
            },
          });

          assert.ok(membership);
          assert.equal(membership.role, "MANAGER");
        },
      );

      await t.test(
        "invitation registration rejects reused tokens",
        async () => {
          assert.ok(newAccountInvitation);

          const response = await fetch(
            `${baseUrl}/api/v1/auth/invitations/register`,
            {
              method: "POST",
              headers: jsonHeaders(),
              body: JSON.stringify({
                token: newAccountInvitation.token,
                name: "Another New User",
                password: "OpsPulse-Invitation-Password-2026!",
              }),
            },
          );

          assert.equal(response.status, 404);
        },
      );

      await t.test("revokes a pending invitation", async () => {
        const create = await fetch(
          `${baseUrl}/api/v1/organizations/invitations`,
          {
            method: "POST",
            headers: organizationHeaders(tokens.owner),
            body: JSON.stringify({
              email: `organization-revoke-${uniqueId}@example.com`,
              role: "MEMBER",
            }),
          },
        );

        assert.equal(create.status, 201);

        const createPayload = await create.json();
        const invitationId = createPayload.data.invitation.id;

        const revoke = await fetch(
          `${baseUrl}/api/v1/organizations/invitations/${invitationId}`,
          {
            method: "DELETE",
            headers: organizationHeaders(tokens.owner),
          },
        );

        assert.equal(revoke.status, 200);

        const stored = await prisma.invitation.findUniqueOrThrow({
          where: { id: invitationId },
          select: { status: true },
        });

        assert.equal(stored.status, "REVOKED");
      });

      await t.test(
        "ADMIN can create invitations but cannot assign OWNER",
        async () => {
          const forbidden = await fetch(
            `${baseUrl}/api/v1/organizations/invitations`,
            {
              method: "POST",
              headers: organizationHeaders(tokens.admin),
              body: JSON.stringify({
                email: `organization-owner-invite-${uniqueId}@example.com`,
                role: "OWNER",
              }),
            },
          );

          assert.equal(forbidden.status, 400);

          const allowed = await fetch(
            `${baseUrl}/api/v1/organizations/invitations`,
            {
              method: "POST",
              headers: organizationHeaders(tokens.admin),
              body: JSON.stringify({
                email: `organization-admin-invite-${uniqueId}@example.com`,
                role: "MEMBER",
              }),
            },
          );

          assert.equal(allowed.status, 201);
        },
      );

      await t.test(
        "rejects state-changing requests from an untrusted origin",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/organizations/current`,
            {
              method: "PATCH",
              headers: {
                Cookie: cookie(tokens.owner),
                "X-Organization-Id": organization.id,
                Origin: "https://untrusted.example",
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ name: "Untrusted Update" }),
            },
          );

          assert.equal(response.status, 403);

          const payload = await response.json();
          assert.equal(payload.error.code, "ORIGIN_NOT_ALLOWED");
        },
      );
    });
  } finally {
    if (organizationIds.length > 0) {
      await prisma.invitation.deleteMany({
        where: { organizationId: { in: organizationIds } },
      });
    }

    if (userIds.length > 0) {
      await prisma.session.deleteMany({
        where: { userId: { in: userIds } },
      });

      await prisma.membership.deleteMany({
        where: { userId: { in: userIds } },
      });
    }

    if (organizationIds.length > 0) {
      await prisma.organization.deleteMany({
        where: { id: { in: organizationIds } },
      });
    }

    if (userIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: userIds } },
      });
    }
  }
});
