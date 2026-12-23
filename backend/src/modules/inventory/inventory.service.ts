import { createHash } from "node:crypto";

import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";
import { createOrganizationNotifications } from "../notifications/notification-persistence.service.js";

import type {
  CreateStockAdjustmentInput,
  InventoryContext,
  ListInventoryQuery,
  ListMovementsQuery,
} from "./inventory.types.js";

function createAdjustmentFingerprint(input: CreateStockAdjustmentInput) {
  const canonicalPayload = JSON.stringify({
    productId: input.productId,
    type: input.type,
    quantity: new Prisma.Decimal(input.quantity).toFixed(4),
    reason: input.reason,
    referenceType: input.referenceType ?? null,
    referenceId: input.referenceId ?? null,
    notes: input.notes ?? null,
  });

  return createHash("sha256").update(canonicalPayload).digest("hex");
}

function isUniqueConstraintError(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function findExistingStockAdjustment(
  client: Prisma.TransactionClient | typeof prisma,
  context: InventoryContext,
  idempotencyKey: string,
  fingerprint: string,
) {
  const existing = await client.stockMovement.findUnique({
    where: {
      organizationId_idempotencyKey: {
        organizationId: context.organizationId,
        idempotencyKey,
      },
    },
    include: {
      inventoryItem: {
        include: {
          product: {
            select: {
              id: true,
              name: true,
              sku: true,
            },
          },
        },
      },
    },
  });

  if (!existing) {
    return null;
  }

  if (existing.requestFingerprint !== fingerprint) {
    throw new ApiError(
      409,
      "IDEMPOTENCY_KEY_REUSED",
      "This idempotency key has already been used with a different stock adjustment.",
    );
  }

  const { inventoryItem, ...movement } = existing;

  // Use the original movement's balance snapshot rather than the
  // current inventory balance, which may have changed since the request.
  const onHand = existing.onHandAfter ?? inventoryItem.onHand;
  const available =
    existing.availableAfter ??
    inventoryItem.onHand.minus(inventoryItem.reserved);
  const reserved = onHand.minus(available);

  return {
    product: inventoryItem.product,
    inventory: {
      ...inventoryItem,
      onHand,
      reserved,
      available,
      updatedAt: existing.createdAt,
    },
    movement,
    replayed: true as const,
  };
}

export async function createStockAdjustment(
  context: InventoryContext,
  input: CreateStockAdjustmentInput,
  idempotencyKey: string,
) {
  const normalizedKey = idempotencyKey.trim();

  if (!normalizedKey || normalizedKey.length > 255) {
    throw new ApiError(
      400,
      "INVALID_IDEMPOTENCY_KEY",
      "The Idempotency-Key header must contain between 1 and 255 characters.",
    );
  }

  const actorId = context.userId;

  if (typeof actorId !== "string" || actorId.trim().length === 0) {
    throw new ApiError(
      401,
      "AUTHENTICATED_USER_REQUIRED",
      "An authenticated user is required to adjust inventory.",
    );
  }

  const fingerprint = createAdjustmentFingerprint(input);

  // Fast path: return a previously committed request without
  // acquiring inventory locks or modifying stock.
  const existing = await findExistingStockAdjustment(
    prisma,
    context,
    normalizedKey,
    fingerprint,
  );

  if (existing) {
    return existing;
  }

  const delta =
    input.type === "OUT"
      ? new Prisma.Decimal(input.quantity).negated()
      : new Prisma.Decimal(input.quantity);

  try {
    return await prisma.$transaction(async (tx) => {
      // Recheck inside the transaction. This handles a duplicate request
      // that committed after the initial lookup.
      const existingInsideTransaction = await findExistingStockAdjustment(
        tx,
        context,
        normalizedKey,
        fingerprint,
      );

      if (existingInsideTransaction) {
        return existingInsideTransaction;
      }

      // Verify that the product belongs to this organization.
      const product = await tx.product.findFirst({
        where: {
          id: input.productId,
          organizationId: context.organizationId,
        },
        select: {
          id: true,
          name: true,
          sku: true,
        },
      });

      if (!product) {
        throw new ApiError(
          404,
          "PRODUCT_NOT_FOUND",
          "The requested product was not found in this organization.",
        );
      }

      // Create the inventory record on first stock activity.
      const inventoryItem = await tx.inventoryItem.upsert({
        where: {
          productId_organizationId: {
            productId: product.id,
            organizationId: context.organizationId,
          },
        },
        create: {
          productId: product.id,
          organizationId: context.organizationId,
        },
        update: {},
      });

      // Lock the inventory row until the transaction commits or rolls back.
      await tx.$queryRaw<Array<{ id: string }>>(
        Prisma.sql`
          SELECT "id"
          FROM "InventoryItem"
          WHERE "id" = ${inventoryItem.id}
            AND "organizationId" = ${context.organizationId}
          FOR UPDATE
        `,
      );

      // Recheck after acquiring the inventory lock. This serializes
      // concurrent requests using the same key for the same product.
      const existingAfterLock = await findExistingStockAdjustment(
        tx,
        context,
        normalizedKey,
        fingerprint,
      );

      if (existingAfterLock) {
        return existingAfterLock;
      }

      // Re-read the balance after obtaining the row lock.
      const currentInventory = await tx.inventoryItem.findUnique({
        where: {
          id_organizationId: {
            id: inventoryItem.id,
            organizationId: context.organizationId,
          },
        },
      });

      if (!currentInventory) {
        throw new ApiError(
          404,
          "INVENTORY_ITEM_NOT_FOUND",
          "The inventory record could not be found.",
        );
      }

      const newOnHand = currentInventory.onHand.plus(delta);

      if (newOnHand.lessThan(0)) {
        throw new ApiError(
          409,
          "INSUFFICIENT_STOCK",
          "This adjustment would make physical stock negative.",
          {
            onHand: currentInventory.onHand.toString(),
            requestedQuantity: delta.abs().toString(),
          },
        );
      }

      if (newOnHand.lessThan(currentInventory.reserved)) {
        throw new ApiError(
          409,
          "INSUFFICIENT_AVAILABLE_STOCK",
          "This adjustment would reduce stock below the quantity reserved for orders.",
          {
            onHand: currentInventory.onHand.toString(),
            reserved: currentInventory.reserved.toString(),
            available: currentInventory.onHand
              .minus(currentInventory.reserved)
              .toString(),
          },
        );
      }

      const updatedInventory = await tx.inventoryItem.update({
        where: {
          id_organizationId: {
            id: inventoryItem.id,
            organizationId: context.organizationId,
          },
        },
        data: {
          onHand: newOnHand,
        },
      });

      const availableAfter = updatedInventory.onHand.minus(
        updatedInventory.reserved,
      );

      // The stock change and idempotency record are committed atomically.
      const movement = await tx.stockMovement.create({
        data: {
          organizationId: context.organizationId,
          inventoryItemId: inventoryItem.id,
          type: input.type,
          quantity: delta,
          reason: input.reason,
          referenceType: input.referenceType,
          referenceId: input.referenceId,
          notes: input.notes,
          createdById: context.userId ?? null,
          idempotencyKey: normalizedKey,
          requestFingerprint: fingerprint,
          onHandAfter: updatedInventory.onHand,
          availableAfter,
        },
      });
      await createOrganizationNotifications(tx, {
        organizationId: context.organizationId,
        actorId,
        type: "INVENTORY_ADJUSTED",
        title: "Inventory adjusted",
        message: `Stock for ${product.name} was adjusted.`,
        data: {
          productId: product.id,
          productName: product.name,
          movementId: movement.id,
          quantity: movement.quantity.toString(),
          movementType: movement.type,
        },
      });

      return {
        product,
        inventory: {
          ...updatedInventory,
          available: availableAfter,
        },
        movement,
        replayed: false as const,
      };
    });
  } catch (error) {
    // Concurrent requests for the same key but different inventory rows
    // can race. The organization-scoped unique constraint guarantees
    // only one movement commits. Recover the winning request here.
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    const concurrentResult = await findExistingStockAdjustment(
      prisma,
      context,
      normalizedKey,
      fingerprint,
    );

    if (concurrentResult) {
      return concurrentResult;
    }

    throw error;
  }
}

export async function listInventory(
  context: InventoryContext,
  query: ListInventoryQuery,
) {
  const conditions: Prisma.Sql[] = [
    Prisma.sql`p."organizationId" = ${context.organizationId}`,
  ];

  if (query.search) {
    const search = `%${query.search}%`;

    conditions.push(
      Prisma.sql`(
        p."name" ILIKE ${search}
        OR COALESCE(p."sku", '') ILIKE ${search}
        OR COALESCE(p."barcode", '') ILIKE ${search}
      )`,
    );
  }

  if (query.stockStatus === "OUT_OF_STOCK") {
    conditions.push(
      Prisma.sql`(
        COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
      ) <= 0`,
    );
  }

  if (query.stockStatus === "LOW_STOCK") {
    conditions.push(
      Prisma.sql`(
        COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
      ) > 0
      AND (
        COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
      ) <= COALESCE(i."reorderLevel", 0)`,
    );
  }

  if (query.stockStatus === "IN_STOCK") {
    conditions.push(
      Prisma.sql`(
        COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
      ) > COALESCE(i."reorderLevel", 0)`,
    );
  }

  const whereClause = Prisma.join(conditions, " AND ");

  const sortColumns: Record<ListInventoryQuery["sortBy"], string> = {
    name: `p."name"`,
    sku: `p."sku"`,
    onHand: `COALESCE(i."onHand", 0)`,
    available: `COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)`,
    reorderLevel: `COALESCE(i."reorderLevel", 0)`,
    updatedAt: `COALESCE(i."updatedAt", p."updatedAt")`,
  };

  // Both values come from validated enums, not user-supplied SQL.
  const sortColumn = Prisma.raw(sortColumns[query.sortBy]);
  const sortDirection = Prisma.raw(query.sortOrder.toUpperCase());

  const offset = (query.page - 1) * query.limit;

  const [items, countResult] = await Promise.all([
    prisma.$queryRaw<
      Array<{
        id: string;
        name: string;
        sku: string | null;
        barcode: string | null;
        productStatus: string;
        currencyCode: string;
        categoryId: string | null;
        categoryName: string | null;
        onHand: string;
        reserved: string;
        available: string;
        reorderLevel: string;
        stockStatus: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
        updatedAt: Date;
      }>
    >(Prisma.sql`
      SELECT
        p."id",
        p."name",
        p."sku",
        p."barcode",
        p."status" AS "productStatus",
        p."currencyCode",
        p."categoryId",
        c."name" AS "categoryName",
        COALESCE(i."onHand", 0)::text AS "onHand",
        COALESCE(i."reserved", 0)::text AS "reserved",
        (
          COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
        )::text AS "available",
        COALESCE(i."reorderLevel", 0)::text AS "reorderLevel",
        CASE
          WHEN (
            COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
          ) <= 0 THEN 'OUT_OF_STOCK'
          WHEN (
            COALESCE(i."onHand", 0) - COALESCE(i."reserved", 0)
          ) <= COALESCE(i."reorderLevel", 0) THEN 'LOW_STOCK'
          ELSE 'IN_STOCK'
        END AS "stockStatus",
        COALESCE(i."updatedAt", p."updatedAt") AS "updatedAt"
      FROM "Product" p
      LEFT JOIN "InventoryItem" i
        ON i."productId" = p."id"
        AND i."organizationId" = p."organizationId"
      LEFT JOIN "Category" c
        ON c."id" = p."categoryId"
        AND c."organizationId" = p."organizationId"
      WHERE ${whereClause}
      ORDER BY ${sortColumn} ${sortDirection}, p."id" ASC
      LIMIT ${query.limit}
      OFFSET ${offset}
    `),
    prisma.$queryRaw<Array<{ total: bigint }>>(Prisma.sql`
      SELECT COUNT(*)::bigint AS "total"
      FROM "Product" p
      LEFT JOIN "InventoryItem" i
        ON i."productId" = p."id"
        AND i."organizationId" = p."organizationId"
      WHERE ${whereClause}
    `),
  ]);

  const total = Number(countResult[0]?.total ?? 0);

  return {
    items,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}

export async function getInventoryDetail(
  context: InventoryContext,
  productId: string,
) {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      organizationId: context.organizationId,
    },
    select: {
      id: true,
      name: true,
      description: true,
      sku: true,
      barcode: true,
      status: true,
      price: true,
      cost: true,
      currencyCode: true,
      category: {
        select: {
          id: true,
          name: true,
        },
      },
      createdAt: true,
      updatedAt: true,
    },
  });

  if (!product) {
    throw new ApiError(
      404,
      "PRODUCT_NOT_FOUND",
      "The requested product was not found in this organization.",
    );
  }

  const inventoryItem = await prisma.inventoryItem.findUnique({
    where: {
      productId_organizationId: {
        productId,
        organizationId: context.organizationId,
      },
    },
    include: {
      _count: {
        select: {
          movements: true,
        },
      },
    },
  });

  if (!inventoryItem) {
    return {
      product,
      inventory: {
        onHand: "0",
        reserved: "0",
        available: "0",
        reorderLevel: "0",
        movementCount: 0,
        updatedAt: product.updatedAt,
      },
    };
  }

  return {
    product,
    inventory: {
      id: inventoryItem.id,
      onHand: inventoryItem.onHand.toString(),
      reserved: inventoryItem.reserved.toString(),
      available: inventoryItem.onHand.minus(inventoryItem.reserved).toString(),
      reorderLevel: inventoryItem.reorderLevel.toString(),
      movementCount: inventoryItem._count.movements,
      createdAt: inventoryItem.createdAt,
      updatedAt: inventoryItem.updatedAt,
    },
  };
}

export async function listStockMovements(
  context: InventoryContext,
  productId: string,
  query: ListMovementsQuery,
) {
  const product = await prisma.product.findFirst({
    where: {
      id: productId,
      organizationId: context.organizationId,
    },
    select: {
      id: true,
      name: true,
      sku: true,
    },
  });

  if (!product) {
    throw new ApiError(
      404,
      "PRODUCT_NOT_FOUND",
      "The requested product was not found in this organization.",
    );
  }

  const inventoryItem = await prisma.inventoryItem.findUnique({
    where: {
      productId_organizationId: {
        productId,
        organizationId: context.organizationId,
      },
    },
    select: {
      id: true,
    },
  });

  const offset = (query.page - 1) * query.limit;

  if (!inventoryItem) {
    return {
      product,
      movements: [],
      pagination: {
        page: query.page,
        limit: query.limit,
        total: 0,
        totalPages: 0,
      },
    };
  }

  const where = {
    organizationId: context.organizationId,
    inventoryItemId: inventoryItem.id,
    ...(query.type ? { type: query.type } : {}),
  };

  const [movements, total] = await Promise.all([
    prisma.stockMovement.findMany({
      where,
      include: {
        createdBy: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: query.sortOrder,
      },
      skip: offset,
      take: query.limit,
    }),
    prisma.stockMovement.count({ where }),
  ]);

  return {
    product,
    movements,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit),
    },
  };
}
