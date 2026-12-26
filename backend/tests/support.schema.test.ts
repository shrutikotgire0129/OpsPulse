import assert from "node:assert/strict";
import test from "node:test";

import {
  assignSupportTicketSchema,
  createSupportTicketMessageSchema,
  createSupportTicketSchema,
  listSupportTicketsQuerySchema,
  supportTicketIdParamsSchema,
  updateSupportTicketPrioritySchema,
  updateSupportTicketStatusSchema,
} from "../src/modules/support/support.schema.js";

const validTicket = {
  subject: "Unable to update inventory",
  description: "The inventory quantity does not update after saving.",
};

test("Valid support ticket input is accepted", () => {
  assert.equal(createSupportTicketSchema.safeParse(validTicket).success, true);
});

test("Support ticket defaults are applied", () => {
  const result = createSupportTicketSchema.safeParse(validTicket);

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.category, "OTHER");
    assert.equal(result.data.priority, "NORMAL");
  }
});

test("Support ticket subject and description are trimmed", () => {
  const result = createSupportTicketSchema.safeParse({
    subject: "  Inventory issue  ",
    description: "  The inventory update fails.  ",
  });

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.subject, "Inventory issue");
    assert.equal(result.data.description, "The inventory update fails.");
  }
});

test("Short or oversized support ticket fields are rejected", () => {
  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "Test",
      description: "A sufficiently long description.",
    }).success,
    false,
  );

  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "Valid subject",
      description: "A".repeat(10001),
    }).success,
    false,
  );

  assert.equal(
    createSupportTicketSchema.safeParse({
      subject: "A".repeat(201),
      description: "A sufficiently long description.",
    }).success,
    false,
  );
});

test("Supported ticket categories and priorities are accepted", () => {
  for (const category of [
    "TECHNICAL",
    "BILLING",
    "ACCOUNT_ACCESS",
    "FEATURE_REQUEST",
    "OTHER",
  ]) {
    assert.equal(
      createSupportTicketSchema.safeParse({
        ...validTicket,
        category,
      }).success,
      true,
    );
  }

  for (const priority of ["LOW", "NORMAL", "HIGH", "URGENT"]) {
    assert.equal(
      createSupportTicketSchema.safeParse({
        ...validTicket,
        priority,
      }).success,
      true,
    );
  }
});

test("Unsupported ticket categories and priorities are rejected", () => {
  assert.equal(
    createSupportTicketSchema.safeParse({
      ...validTicket,
      category: "GENERAL",
    }).success,
    false,
  );

  assert.equal(
    createSupportTicketSchema.safeParse({
      ...validTicket,
      priority: "CRITICAL",
    }).success,
    false,
  );
});

test("Unexpected ticket creation fields are rejected", () => {
  assert.equal(
    createSupportTicketSchema.safeParse({
      ...validTicket,
      organizationId: "another-organization",
    }).success,
    false,
  );
});

test("Support ticket list query defaults are applied", () => {
  const result = listSupportTicketsQuerySchema.safeParse({});

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.page, 1);
    assert.equal(result.data.limit, 20);
  }
});

test("Support ticket list query accepts valid filters", () => {
  const result = listSupportTicketsQuerySchema.safeParse({
    page: "2",
    limit: "50",
    status: "IN_PROGRESS",
    priority: "HIGH",
    category: "TECHNICAL",
  });

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.page, 2);
    assert.equal(result.data.limit, 50);
  }
});

test("Invalid pagination and ticket filters are rejected", () => {
  for (const query of [
    { page: "0" },
    { page: "1.5" },
    { limit: "0" },
    { limit: "101" },
    { status: "INVALID" },
    { priority: "CRITICAL" },
    { category: "GENERAL" },
  ]) {
    assert.equal(
      listSupportTicketsQuerySchema.safeParse(query).success,
      false,
      `Expected ${JSON.stringify(query)} to be rejected.`,
    );
  }
});

test("Unexpected support ticket list query fields are rejected", () => {
  assert.equal(
    listSupportTicketsQuerySchema.safeParse({
      page: "1",
      organizationId: "another-organization",
    }).success,
    false,
  );
});

test("Valid ticket IDs are accepted", () => {
  assert.equal(
    supportTicketIdParamsSchema.safeParse({ ticketId: "ticket_123" }).success,
    true,
  );
});

test("Empty and oversized ticket IDs are rejected", () => {
  assert.equal(
    supportTicketIdParamsSchema.safeParse({ ticketId: " " }).success,
    false,
  );

  assert.equal(
    supportTicketIdParamsSchema.safeParse({
      ticketId: "a".repeat(31),
    }).success,
    false,
  );
});

test("Valid support ticket messages are accepted and trimmed", () => {
  const result = createSupportTicketMessageSchema.safeParse({
    body: "  Please investigate this issue.  ",
  });

  assert.equal(result.success, true);

  if (result.success) {
    assert.equal(result.data.body, "Please investigate this issue.");
  }
});

test("Empty and oversized support ticket messages are rejected", () => {
  assert.equal(
    createSupportTicketMessageSchema.safeParse({ body: " " }).success,
    false,
  );

  assert.equal(
    createSupportTicketMessageSchema.safeParse({
      body: "A".repeat(10001),
    }).success,
    false,
  );
});

test("Valid ticket status updates are accepted", () => {
  for (const status of [
    "OPEN",
    "IN_PROGRESS",
    "WAITING_ON_CUSTOMER",
    "RESOLVED",
    "CLOSED",
  ]) {
    assert.equal(
      updateSupportTicketStatusSchema.safeParse({ status }).success,
      true,
    );
  }
});

test("Invalid ticket status updates are rejected", () => {
  assert.equal(
    updateSupportTicketStatusSchema.safeParse({
      status: "PENDING",
    }).success,
    false,
  );
});

test("Valid ticket priority updates are accepted", () => {
  for (const priority of ["LOW", "NORMAL", "HIGH", "URGENT"]) {
    assert.equal(
      updateSupportTicketPrioritySchema.safeParse({ priority }).success,
      true,
    );
  }
});

test("Invalid ticket priority updates are rejected", () => {
  assert.equal(
    updateSupportTicketPrioritySchema.safeParse({
      priority: "CRITICAL",
    }).success,
    false,
  );
});

test("Ticket assignment accepts member IDs and null", () => {
  assert.equal(
    assignSupportTicketSchema.safeParse({
      assigneeId: "user_123",
    }).success,
    true,
  );

  assert.equal(
    assignSupportTicketSchema.safeParse({
      assigneeId: null,
    }).success,
    true,
  );
});

test("Ticket assignment rejects invalid assignee IDs", () => {
  assert.equal(
    assignSupportTicketSchema.safeParse({
      assigneeId: "",
    }).success,
    false,
  );

  assert.equal(
    assignSupportTicketSchema.safeParse({
      assigneeId: "a".repeat(31),
    }).success,
    false,
  );
});

test("Status, priority and assignment reject unexpected fields", () => {
  assert.equal(
    updateSupportTicketStatusSchema.safeParse({
      status: "OPEN",
      organizationId: "another-organization",
    }).success,
    false,
  );

  assert.equal(
    updateSupportTicketPrioritySchema.safeParse({
      priority: "HIGH",
      organizationId: "another-organization",
    }).success,
    false,
  );

  assert.equal(
    assignSupportTicketSchema.safeParse({
      assigneeId: null,
      organizationId: "another-organization",
    }).success,
    false,
  );
});
