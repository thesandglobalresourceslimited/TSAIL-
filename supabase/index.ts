import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type" };
const json = (o: unknown) => new Response(JSON.stringify(o), { headers: { ...cors, "Content-Type": "application/json" } });
const DOMAIN = "staff.inventory.app";
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    const svc = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: { user } } = await svc.auth.getUser((req.headers.get("Authorization") || "").replace("Bearer ", ""));
    if (!user) return json({ error: "Not signed in" });
    const { data: me } = await svc.from("profiles").select("role,status").eq("id", user.id).single();
    if (me?.role !== "admin" || me.status !== "active") return json({ error: "Admin only" });
    const b = await req.json();
    if (b.action === "create_staff") {
      const username = String(b.username || "").trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
      if (!username || String(b.password || "").length < 8 || !String(b.name || "").trim()) return json({ error: "Name, username and a password of 8+ characters are required" });
      const { data: sr } = await svc.from("showrooms").select("id").eq("id", b.showroomId).maybeSingle();
      if (!sr) return json({ error: "Choose a showroom first" });
      const { data: u, error } = await svc.auth.admin.createUser({ email: `${username}@${DOMAIN}`, password: b.password, email_confirm: true });
      if (error) return json({ error: "Username already taken" });
      const { error: pe } = await svc.from("profiles").insert({ id: u.user.id, name: b.name.trim(), username, role: "staff", showroom_id: b.showroomId });
      if (pe) { await svc.auth.admin.deleteUser(u.user.id); return json({ error: pe.message }); }
      return json({ ok: true });
    }
    const { data: t } = await svc.from("profiles").select("role").eq("id", b.uid).single();
    if (t?.role !== "staff") return json({ error: "Not a staff account" });
    if (b.action === "set_status") {
      await svc.auth.admin.updateUserById(b.uid, { ban_duration: b.active ? "none" : "876000h" });
      await svc.from("profiles").update({ status: b.active ? "active" : "suspended" }).eq("id", b.uid);
      return json({ ok: true });
    }
    if (b.action === "reset_password") {
      if (String(b.password || "").length < 8) return json({ error: "Password must be 8+ characters" });
      await svc.auth.admin.updateUserById(b.uid, { password: b.password });
      return json({ ok: true });
    }
    return json({ error: "Unknown action" });
  } catch (e) { return json({ error: String(e) }); }
});
