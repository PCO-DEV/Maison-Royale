import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";
const PERMISSION_KEYS = ["overview", "orders_view", "orders_manage", "reservations_view", "reservations_manage", "menu_manage", "delivery_manage"];

function validOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return false;
  try {
    const host = new URL(origin).hostname;
    return host === "localhost" || (host.endsWith(".vercel.app") && host.includes("maison-royale"));
  } catch { return false; }
}
function bearer(req) {
  const value = req.headers.authorization || "";
  return value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}
function cleanPermissions(value) {
  const source = value && typeof value === "object" && !Array.isArray(value) ? value : {};
  const result = {};
  for (const key of PERMISSION_KEYS) result[key] = source[key] === true;
  if (result.orders_manage) result.orders_view = true;
  if (result.reservations_manage) result.reservations_view = true;
  return result;
}
async function requireOwnerOrAdmin(db, token) {
  if (!token) return { error: "Please sign in.", status: 401 };
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return { error: "Your session is invalid or expired.", status: 401 };
  const { data: membership, error: memberError } = await db.from("restaurant_members")
    .select("role").eq("restaurant_id", RESTAURANT_ID).eq("user_id", data.user.id).maybeSingle();
  if (memberError) throw memberError;
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return { error: "Only the owner or an admin can create or manage co-admin accounts.", status: 403 };
  }
  return { user: data.user, role: membership.role };
}
async function listCoAdmins(db) {
  const { data: members, error } = await db.from("restaurant_members")
    .select("user_id, role, created_at").eq("restaurant_id", RESTAURANT_ID)
    .eq("role", "co_admin").order("created_at", { ascending: false });
  if (error) throw error;
  return Promise.all((members || []).map(async member => {
    const [{ data: auth }, { data: permissionRow }] = await Promise.all([
      db.auth.admin.getUserById(member.user_id),
      db.from("co_admin_permissions").select("permissions")
        .eq("restaurant_id", RESTAURANT_ID).eq("user_id", member.user_id).maybeSingle()
    ]);
    return {
      userId: member.user_id,
      name: auth?.user?.user_metadata?.full_name || auth?.user?.user_metadata?.name || "",
      email: auth?.user?.email || "Email unavailable",
      createdAt: member.created_at,
      permissions: cleanPermissions(permissionRow?.permissions)
    };
  }));
}
export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return reply(res, 405, { error: "Method not allowed." });
  }
  if (!validOrigin(req)) return reply(res, 403, { error: "Request origin not allowed." });
  try {
    const db = getAdminDatabase();
    const auth = await requireOwnerOrAdmin(db, bearer(req));
    if (auth.error) return reply(res, auth.status, { error: auth.error });

    if (req.method === "GET") {
      return reply(res, 200, { coAdmins: await listCoAdmins(db) });
    }

    const body = readBody(req);
    const action = clean(body.action, 40);

    if (action === "create_co_admin") {
      const name = clean(body.name, 100);
      const email = clean(body.email, 254).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      const permissions = cleanPermissions(body.permissions);
      if (!name) return reply(res, 400, { error: "Enter the co-admin's full name." });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(res, 400, { error: "Enter a valid email address." });
      if (password.length < 12) return reply(res, 400, { error: "Use an initial password with at least 12 characters." });
      const { data: created, error: createError } = await db.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: name, maison_royale_role: "co_admin" }
      });
      if (createError) return reply(res, 400, { error: createError.message });
      const userId = created.user.id;
      const { error: memberError } = await db.from("restaurant_members").insert({
        restaurant_id: RESTAURANT_ID, user_id: userId, role: "co_admin"
      });
      if (memberError) {
        await db.auth.admin.deleteUser(userId);
        throw memberError;
      }
      const { error: permissionError } = await db.from("co_admin_permissions").insert({
        restaurant_id: RESTAURANT_ID, user_id: userId, permissions,
        created_by: auth.user.id, updated_by: auth.user.id
      });
      if (permissionError) {
        await db.from("restaurant_members").delete().eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId);
        await db.auth.admin.deleteUser(userId);
        throw permissionError;
      }
      return reply(res, 201, {
        ok: true,
        message: "Co-admin login created. Share the initial password privately.",
        coAdmin: { userId, name, email, permissions }
      });
    }

    const userId = clean(body.userId, 80);
    if (!/^[0-9a-f-]{36}$/i.test(userId)) return reply(res, 400, { error: "A valid co-admin account is required." });
    const { data: target, error: targetError } = await db.from("restaurant_members")
      .select("user_id").eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId)
      .eq("role", "co_admin").maybeSingle();
    if (targetError) throw targetError;
    if (!target) return reply(res, 404, { error: "Co-admin account not found." });

    if (action === "update_permissions") {
      const permissions = cleanPermissions(body.permissions);
      const { error } = await db.from("co_admin_permissions").upsert({
        restaurant_id: RESTAURANT_ID, user_id: userId, permissions,
        updated_by: auth.user.id, updated_at: new Date().toISOString()
      }, { onConflict: "restaurant_id,user_id" });
      if (error) throw error;
      return reply(res, 200, { ok: true, message: "Co-admin permissions updated.", permissions });
    }

    if (action === "revoke_co_admin") {
      const { error: permissionError } = await db.from("co_admin_permissions").delete()
        .eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId);
      if (permissionError) throw permissionError;
      const { error: memberError } = await db.from("restaurant_members").delete()
        .eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId).eq("role", "co_admin");
      if (memberError) throw memberError;
      return reply(res, 200, { ok: true, message: "Co-admin access revoked. The account can no longer enter the Maison Royale staff dashboard." });
    }

    return reply(res, 400, { error: "Unknown co-admin management action." });
  } catch (error) {
    console.error("Maison Royale co-admin management error:", error);
    return reply(res, 500, { error: "We couldn't complete that co-admin action. Please try again." });
  }
}
