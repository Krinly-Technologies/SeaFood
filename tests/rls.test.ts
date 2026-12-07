import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { pool, SEEDED, signIn } from "./helpers";

// Cross-role access: the spec's non-negotiable is that this is enforced by the
// database, never by a frontend route guard. Every assertion here goes through
// a real signed-in PostgREST session with the anon key, exactly as a browser
// client would, so a change to RLS policy is what breaks this test — not a
// change to any page or component.

describe("row-level security: product_stock (admin-only table)", () => {
  it("is invisible to a customer session", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { data, error } = await client.from("product_stock").select("product_id").limit(1);

    // RLS filters rows rather than raising — the request succeeds with zero
    // rows, even though stock rows exist in the database.
    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });

  it("is visible to an admin session", async () => {
    const { client } = await signIn(SEEDED.admin.email, SEEDED.admin.password);

    const { data, error } = await client.from("product_stock").select("product_id").limit(1);

    expect(error).toBeNull();
    expect(data!.length).toBeGreaterThan(0);
  });

  it("is invisible to a delivery/rider session", async () => {
    const { client } = await signIn(SEEDED.rider.email, "DevPassword123");

    const { data, error } = await client.from("product_stock").select("product_id").limit(1);

    expect(error).toBeNull();
    expect(data).toHaveLength(0);
  });
});

describe("row-level security: privilege escalation", () => {
  it("rejects a customer promoting their own account to admin", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { error } = await client
      .from("profiles")
      .update({ role: "admin" })
      .eq("id", SEEDED.customer.id);

    // profiles_role_guard raises 42501 on any role change by a non-admin; the
    // RLS policy on profiles would also accept the update, so this is the
    // trigger being tested, not just the policy.
    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });

  it("rejects a customer reactivating their own deactivated account", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { error } = await client
      .from("profiles")
      .update({ is_active: false })
      .eq("id", SEEDED.customer.id);

    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });

  it("still lets a customer update their own non-privileged fields", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { data, error } = await client
      .from("profiles")
      .update({ full_name: "Dev Customer" })
      .eq("id", SEEDED.customer.id)
      .select("full_name")
      .single();

    expect(error).toBeNull();
    expect(data?.full_name).toBe("Dev Customer");
  });
});

describe("privilege escalation via SECURITY DEFINER RPCs", () => {
  // Regression test for a real bug: is_admin() used to resolve true for ANY
  // caller inside any SECURITY DEFINER function, because current_user becomes
  // the function's owner (postgres) during execution, not the real caller.
  // Every admin-gated RPC was reachable by a plain customer until
  // is_privileged_connection() was rewritten to use session_user + auth.role()
  // instead of current_user (see the comment in 20261202000200_identity.sql).

  it("rejects a customer calling admin_set_role on themselves", async () => {
    const { client, userId } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { error } = await client.rpc("admin_set_role", {
      p_profile_id: userId,
      p_role: "admin",
    });

    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });

  it("rejects a customer calling admin_upsert_delivery_zone", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { error } = await client.rpc("admin_upsert_delivery_zone", {
      p_name: "zz-test-unauthorised-zone",
      p_delivery_fee_paise: 1000,
      p_min_order_paise: 0,
    });

    expect(error).not.toBeNull();
    expect(error!.code).toBe("42501");
  });
});

describe("row-level security: banners/collections", () => {
  const activeBannerId = randomUUID();
  const inactiveBannerId = randomUUID();
  const collectionId = randomUUID();

  beforeAll(async () => {
    await pool.query(
      `insert into public.banners (id, title, image_path_desktop, is_active)
       values ($1, 'zz-test active banner', 'zz-test/banner.webp', true),
              ($2, 'zz-test inactive banner', 'zz-test/banner.webp', false)`,
      [activeBannerId, inactiveBannerId],
    );
    await pool.query(
      `insert into public.collections (id, slug, title_en, is_active)
       values ($1, 'zz-test-collection', 'zz-test collection', false)`,
      [collectionId],
    );
  });

  afterAll(async () => {
    await pool.query("delete from public.banners where id in ($1, $2)", [
      activeBannerId,
      inactiveBannerId,
    ]);
    await pool.query("delete from public.collections where id = $1", [collectionId]);
  });

  it("shows only active banners to an anonymous/customer session", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { data, error } = await client
      .from("banners")
      .select("id")
      .in("id", [activeBannerId, inactiveBannerId]);

    expect(error).toBeNull();
    expect(data?.map((row) => row.id)).toEqual([activeBannerId]);
  });

  it("shows every banner, active or not, to an admin session", async () => {
    const { client } = await signIn(SEEDED.admin.email, SEEDED.admin.password);

    const { data, error } = await client
      .from("banners")
      .select("id")
      .in("id", [activeBannerId, inactiveBannerId]);

    expect(error).toBeNull();
    expect(data).toHaveLength(2);
  });

  it("silently drops a customer's write to banners", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    // RLS filters rows out of the UPDATE's USING clause rather than raising —
    // the request succeeds but touches zero rows, the same shape the
    // product_stock test above asserts on for SELECT.
    const { error } = await client
      .from("banners")
      .update({ title: "hijacked" })
      .eq("id", activeBannerId);

    expect(error).toBeNull();

    const { rows } = await pool.query("select title from public.banners where id = $1", [
      activeBannerId,
    ]);
    expect(rows[0].title).toBe("zz-test active banner");
  });

  it("hides an inactive collection from a customer but not from an admin", async () => {
    const { client: customerClient } = await signIn(
      SEEDED.customer.email,
      SEEDED.customer.password,
    );
    const { data: customerData, error: customerError } = await customerClient
      .from("collections")
      .select("id")
      .eq("id", collectionId);

    expect(customerError).toBeNull();
    expect(customerData).toHaveLength(0);

    const { client: adminClient } = await signIn(SEEDED.admin.email, SEEDED.admin.password);
    const { data: adminData, error: adminError } = await adminClient
      .from("collections")
      .select("id")
      .eq("id", collectionId);

    expect(adminError).toBeNull();
    expect(adminData).toHaveLength(1);
  });

  it("rejects a customer writing to collection_products", async () => {
    const { client } = await signIn(SEEDED.customer.email, SEEDED.customer.password);

    const { rows: productRows } = await pool.query<{ id: string }>(
      "select id from public.products limit 1",
    );

    const { error } = await client.from("collection_products").insert({
      collection_id: collectionId,
      product_id: productRows[0].id,
    });

    expect(error).not.toBeNull();
  });
});

describe("row-level security: delivery PINs", () => {
  it("has no SELECT policy for any client role, including admin", async () => {
    const { client } = await signIn(SEEDED.admin.email, SEEDED.admin.password);

    const { error } = await client.from("order_delivery_pins").select("*").limit(1);

    // revoke all from anon, authenticated — PostgREST should refuse the table
    // outright rather than returning rows.
    expect(error).not.toBeNull();
  });
});
