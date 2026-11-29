import { Prisma } from "../../generated/prisma/client.js";

import { ApiError } from "../../lib/http/api-error.js";
import { prisma } from "../../lib/prisma.js";

import type {
  CreateStockAdjustmentInput,
  InventoryContext,
  ListInventoryQuery,
  ListMovementsQuery,
} from "./inventory.types.js";

export async function createStockAdjustment(
  context: InventoryContext,
  input: CreateStockAdjustmentInput,
) {
  const delta =
    input.type === "OUT"
      ? new Prisma.Decimal(input.quantity).negated()
      : new Prisma.Decimal(input.quantity);

  return prisma.$transaction(async (tx) => {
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
      },
    });

    return {
      product,
      inventory: {
        ...updatedInventory,
        available: updatedInventory.onHand.minus(updatedInventory.reserved),
      },
      movement,
    };
  });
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
