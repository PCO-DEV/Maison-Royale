import { getAdminDatabase, readBody, clean, reply } from "../server/supabase.js";

const RESTAURANT_ID = "6b1a0a3f-5e1e-4ba3-b6be-2e39b68f5705";
const ADMIN_ROLES = new Set(["owner", "admin", "co_admin"]);

async function hasPermission(db, userId, role, permission) {
  if (role === "owner" || role === "admin") return true;
  if (role !== "co_admin") return false;
  const { data, error } = await db.from("co_admin_permissions").select("permissions")
    .eq("restaurant_id", RESTAURANT_ID).eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.permissions?.[permission] === true;
}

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

async function requireAdmin(db, token) {
  if (!token) return { error: "Please sign in to manage staff.", status: 401 };
  const { data, error } = await db.auth.getUser(token);
  if (error || !data?.user) return { error: "Your staff session is invalid or expired.", status: 401 };
  const { data: membership, error: memberError } = await db.from("restaurant_members")
    .select("role").eq("restaurant_id", RESTAURANT_ID).eq("user_id", data.user.id).maybeSingle();
  if (memberError) throw memberError;
  if (!membership || !ADMIN_ROLES.has(membership.role)) {
    return { error: "Only an owner, admin or authorised co-admin can manage delivery staff.", status: 403 };
  }
  if (!(await hasPermission(db, data.user.id, membership.role, "delivery_manage"))) {
    return { error: "You do not have permission to manage delivery staff.", status: 403 };
  }
  return { user: data.user, role: membership.role };
}

export default async function handler(req, res) {
  if (!["GET", "POST"].includes(req.method)) {
    res.setHeader("Allow", "GET, POST");
    return reply(res, 405, { error: "Method not allowed." });
  }
  if (!validOrigin(req)) return reply(res, 403, { error: "Request origin not allowed." });

  try {
    const db = getAdminDatabase();
    const auth = await requireAdmin(db, bearer(req));
    if (auth.error) return reply(res, auth.status, { error: auth.error });

    if (req.method === "GET") {
      const { data: members, error } = await db.from("restaurant_members")
        .select("user_id, role, created_at")
        .eq("restaurant_id", RESTAURANT_ID)
        .eq("role", "delivery")
        .order("created_at", { ascending: false });
      if (error) throw error;
      const staff = await Promise.all((members || []).map(async member => {
        const { data } = await db.auth.admin.getUserById(member.user_id);
        return {
          userId: member.user_id,
          role: member.role,
          createdAt: member.created_at,
          email: data?.user?.email || "Email unavailable",
          name: data?.user?.user_metadata?.full_name || data?.user?.user_metadata?.name || ""
        };
      }));
      return reply(res, 200, { staff });
    }

    const body = readBody(req);
    const action = clean(body.action, 30);

    if (action === "create_delivery") {
      const name = clean(body.name, 100);
      const email = clean(body.email, 254).toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      if (!name) return reply(res, 400, { error: "Enter the delivery person's name." });
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return reply(res, 400, { error: "Enter a valid email address." });
      if (password.length < 12) return reply(res, 400, { error: "Use a password with at least 12 characters." });

      const { data: created, error: createError } = await db.auth.admin.createUser({
        email, password, email_confirm: true,
        user_metadata: { full_name: name, maison_royale_role: "delivery" }
      });
      if (createError) return reply(res, 400, { error: createError.message });
      const { error: membershipError } = await db.from("restaurant_members").insert({
        restaurant_id: RESTAURANT_ID, user_id: created.user.id, role: "delivery"
      });
      if (membershipError) {
        await db.auth.admin.deleteUser(created.user.id);
        throw membershipError;
      }
      return reply(res, 201, {
        ok: true,
        staff: { userId: created.user.id, name, email, role: "delivery" },
        message: "Delivery account created. Share the sign-in details with the staff member privately."
      });
    }

    if (action === "assign_delivery") {
      const orderId = clean(body.orderId, 80);
      const deliveryUserId = clean(body.deliveryUserId, 80);
      if (!/^[0-9a-f-]{36}$/i.test(orderId) || !/^[0-9a-f-]{36}$/i.test(deliveryUserId)) {
        return reply(res, 400, { error: "A valid order and delivery account are required." });
      }
      const { data: deliveryMember, error: deliveryError } = await db.from("restaurant_members")
        .select("user_id").eq("restaurant_id", RESTAURANT_ID)
        .eq("user_id", deliveryUserId).eq("role", "delivery").maybeSingle();
      if (deliveryError) throw deliveryError;
      if (!deliveryMember) return reply(res, 400, { error: "Choose an active Maison Royale delivery account." });

      const { data: order, error: orderError } = await db.from("orders")
        .select("id, status").eq("id", orderId).eq("restaurant_id", RESTAURANT_ID).maybeSingle();
      if (orderError) throw orderError;
      if (!order || !["ready", "out_for_delivery"].includes(order.status)) {
        return reply(res, 409, { error: "Only orders marked Ready or Out for delivery can be assigned." });
      }
      const { error: updateError } = await db.from("orders")
        .update({ assigned_delivery_user_id: deliveryUserId, updated_at: new Date().toISOString() })
        .eq("id", orderId).eq("restaurant_id", RESTAURANT_ID);
      if (updateError) throw updateError;
      const { error: eventError } = await db.from("order_delivery_events").insert({
        restaurant_id: RESTAURANT_ID, order_id: orderId, actor_user_id: auth.user.id,
        event_type: "delivery_assigned", details: { delivery_user_id: deliveryUserId }
      });
      if (eventError) console.error("Maison Royale assignment event logging failed:", eventError);
      return reply(res, 200, { ok: true, message: "Delivery assigned successfully." });
    }

    return reply(res, 400, { error: "Unknown staff management action." });
  } catch (error) {
    console.error("Maison Royale staff management error:", error);
    return reply(res, 500, { error: "We couldn't complete that staff action. Please try again." });
  }
}
