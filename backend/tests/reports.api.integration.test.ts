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
        if (error) {
          reject(error);
        } else {
          resolve();
        }
      });
    });
  }
}

test("Reports API authentication and authorization integration", async (t) => {
  const databaseName = decodeURIComponent(
    new URL(env.DATABASE_URL).pathname.replace(/^\/+/, ""),
  );

  assert.equal(
    databaseName,
    "opspulse_test",
    `Reports API tests require database "opspulse_test", received "${databaseName}". No test records were created.`,
  );

  const uniqueId = randomUUID().replace(/-/g, "");

  const userIds: string[] = [];
  const organizationIds: string[] = [];

  const tokens = {
    owner: generateSessionToken(),
    analyst: generateSessionToken(),
    member: generateSessionToken(),
    outsider: generateSessionToken(),
  };

  try {
    const [owner, analyst, member, outsider] = await Promise.all([
      prisma.user.create({
        data: {
          name: "Reports API Owner",
          email: `reports-api-owner-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Reports API Analyst",
          email: `reports-api-analyst-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Reports API Member",
          email: `reports-api-member-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
      prisma.user.create({
        data: {
          name: "Reports API Outsider",
          email: `reports-api-outsider-${uniqueId}@example.com`,
        },
        select: { id: true },
      }),
    ]);

    userIds.push(owner.id, analyst.id, member.id, outsider.id);

    const organization = await prisma.organization.create({
      data: {
        name: "Reports API Test Organization",
        slug: `reports-api-${uniqueId}`,
        status: "ACTIVE",
        currencyCode: "INR",
        timezone: "UTC",
      },
      select: { id: true },
    });

    organizationIds.push(organization.id);

    const outsiderOrganization = await prisma.organization.create({
      data: {
        name: "Reports API Outsider Organization",
        slug: `reports-api-outsider-${uniqueId}`,
        status: "ACTIVE",
        currencyCode: "USD",
        timezone: "UTC",
      },
      select: { id: true },
    });

    organizationIds.push(outsiderOrganization.id);

    await prisma.membership.createMany({
      data: [
        {
          userId: owner.id,
          organizationId: organization.id,
          role: "OWNER",
        },
        {
          userId: analyst.id,
          organizationId: organization.id,
          role: "ANALYST",
        },
        {
          userId: member.id,
          organizationId: organization.id,
          role: "MEMBER",
        },
        {
          userId: outsider.id,
          organizationId: outsiderOrganization.id,
          role: "OWNER",
        },
      ],
    });

    await prisma.session.createMany({
      data: [
        {
          userId: owner.id,
          tokenHash: hashSessionToken(tokens.owner),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: analyst.id,
          tokenHash: hashSessionToken(tokens.analyst),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: member.id,
          tokenHash: hashSessionToken(tokens.member),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
        {
          userId: outsider.id,
          tokenHash: hashSessionToken(tokens.outsider),
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        },
      ],
    });

    const organizationHeader = {
      "X-Organization-Id": organization.id,
      Origin: new URL(env.FRONTEND_URL).origin,
    };

    const cookie = (token: string) => `${SESSION_COOKIE_NAME}=${token}`;

    const reportPaths = [
      "/api/v1/reports/sales",
      "/api/v1/reports/products",
      "/api/v1/reports/customers",
    ];

    await withServer(app, async (baseUrl) => {
      await t.test("rejects unauthenticated report requests", async () => {
        for (const path of reportPaths) {
          const response = await fetch(`${baseUrl}${path}`, {
            headers: organizationHeader,
          });

          const payload = await response.json();

          assert.equal(response.status, 401, path);
          assert.equal(payload.success, false, path);
        }
      });

      await t.test(
        "rejects authenticated requests without organization context",
        async () => {
          const response = await fetch(`${baseUrl}/api/v1/reports/sales`, {
            headers: {
              Cookie: cookie(tokens.owner),
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 401);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "ORGANIZATION_CONTEXT_REQUIRED");
        },
      );

      await t.test("OWNER can access all report endpoints", async () => {
        for (const path of reportPaths) {
          const response = await fetch(`${baseUrl}${path}`, {
            headers: {
              Cookie: cookie(tokens.owner),
              ...organizationHeader,
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 200, path);
          assert.equal(payload.success, true, path);
          assert.ok(payload.data.period, path);
        }
      });

      await t.test("ANALYST can access all report endpoints", async () => {
        for (const path of reportPaths) {
          const response = await fetch(`${baseUrl}${path}`, {
            headers: {
              Cookie: cookie(tokens.analyst),
              ...organizationHeader,
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 200, path);
          assert.equal(payload.success, true, path);
          assert.ok(payload.data.period, path);
        }
      });

      await t.test("MEMBER cannot access report endpoints", async () => {
        for (const path of reportPaths) {
          const response = await fetch(`${baseUrl}${path}`, {
            headers: {
              Cookie: cookie(tokens.member),
              ...organizationHeader,
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 403, path);
          assert.equal(payload.success, false, path);
          assert.equal(payload.error.code, "FORBIDDEN", path);
        }
      });

      await t.test(
        "rejects users without membership in the selected organization",
        async () => {
          const response = await fetch(`${baseUrl}/api/v1/reports/sales`, {
            headers: {
              Cookie: cookie(tokens.outsider),
              ...organizationHeader,
            },
          });

          const payload = await response.json();

          assert.equal(response.status, 403);
          assert.equal(payload.success, false);
          assert.equal(payload.error.code, "ORGANIZATION_ACCESS_DENIED");
        },
      );

      await t.test("validates report date-range parameters", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/reports/sales?startDate=2026-11-20`,
          {
            headers: {
              Cookie: cookie(tokens.owner),
              ...organizationHeader,
            },
          },
        );

        const payload = await response.json();

        assert.equal(response.status, 400);
        assert.equal(payload.success, false);
      });

      const exportTypes = ["sales", "products", "customers"] as const;

      await t.test(
        "OWNER can download CSV and PDF exports for every report",
        async () => {
          for (const reportType of exportTypes) {
            for (const format of ["csv", "pdf"] as const) {
              const response = await fetch(
                `${baseUrl}/api/v1/reports/${reportType}/export?format=${format}`,
                {
                  headers: {
                    Cookie: cookie(tokens.owner),
                    ...organizationHeader,
                  },
                },
              );

              assert.equal(response.status, 200, `${reportType} ${format}`);

              const expectedContentType =
                format === "csv"
                  ? "text/csv; charset=utf-8"
                  : "application/pdf";

              assert.equal(
                response.headers.get("content-type"),
                expectedContentType,
              );

              assert.match(
                response.headers.get("content-disposition") ?? "",
                new RegExp(
                  `attachment; filename="opspulse-${reportType}-report-\\d{4}-\\d{2}-\\d{2}-to-\\d{4}-\\d{2}-\\d{2}\\.${format}"`,
                ),
              );

              const file = Buffer.from(await response.arrayBuffer());

              assert.ok(file.length > 0);

              if (format === "csv") {
                const content = file.toString("utf8");

                assert.ok(content.startsWith("\uFEFF"));
                assert.ok(content.includes(reportType.toUpperCase()));
                assert.ok(content.includes("Start date"));
                assert.ok(content.includes("End date"));
              } else {
                assert.equal(file.subarray(0, 5).toString("ascii"), "%PDF-");
              }
            }
          }
        },
      );

      await t.test(
        "ANALYST can download CSV and PDF exports for every report",
        async () => {
          for (const reportType of exportTypes) {
            for (const format of ["csv", "pdf"] as const) {
              const response = await fetch(
                `${baseUrl}/api/v1/reports/${reportType}/export?format=${format}`,
                {
                  headers: {
                    Cookie: cookie(tokens.analyst),
                    ...organizationHeader,
                  },
                },
              );

              assert.equal(response.status, 200, `${reportType} ${format}`);

              const file = Buffer.from(await response.arrayBuffer());

              assert.ok(file.length > 0);

              if (format === "pdf") {
                assert.equal(file.subarray(0, 5).toString("ascii"), "%PDF-");
              } else {
                assert.ok(file.toString("utf8").startsWith("\uFEFF"));
              }
            }
          }
        },
      );

      await t.test("rejects unauthenticated export requests", async () => {
        for (const reportType of exportTypes) {
          const response = await fetch(
            `${baseUrl}/api/v1/reports/${reportType}/export`,
            { headers: organizationHeader },
          );

          assert.equal(response.status, 401, reportType);
        }
      });

      await t.test("MEMBER cannot download report exports", async () => {
        for (const reportType of exportTypes) {
          const response = await fetch(
            `${baseUrl}/api/v1/reports/${reportType}/export`,
            {
              headers: {
                Cookie: cookie(tokens.member),
                ...organizationHeader,
              },
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 403, reportType);
          assert.equal(payload.error.code, "FORBIDDEN");
        }
      });

      await t.test(
        "rejects export requests from users outside the selected organization",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/reports/sales/export`,
            {
              headers: {
                Cookie: cookie(tokens.outsider),
                ...organizationHeader,
              },
            },
          );

          const payload = await response.json();

          assert.equal(response.status, 403);
          assert.equal(payload.error.code, "ORGANIZATION_ACCESS_DENIED");
        },
      );

      await t.test("rejects unsupported export report types", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/reports/inventory/export`,
          {
            headers: {
              Cookie: cookie(tokens.owner),
              ...organizationHeader,
            },
          },
        );

        assert.equal(response.status, 400);
      });

      await t.test("rejects unsupported export formats", async () => {
        const response = await fetch(
          `${baseUrl}/api/v1/reports/sales/export?format=xlsx`,
          {
            headers: {
              Cookie: cookie(tokens.owner),
              ...organizationHeader,
            },
          },
        );

        assert.equal(response.status, 400);
      });

      await t.test(
        "rejects invalid custom date ranges for exports",
        async () => {
          const response = await fetch(
            `${baseUrl}/api/v1/reports/sales/export?format=csv&startDate=2026-11-20`,
            {
              headers: {
                Cookie: cookie(tokens.owner),
                ...organizationHeader,
              },
            },
          );

          assert.equal(response.status, 400);
        },
      );
    });
  } finally {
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
