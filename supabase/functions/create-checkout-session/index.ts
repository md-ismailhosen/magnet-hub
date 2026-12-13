import { createClient } from "npm:@supabase/supabase-js@2";

const jsonHeaders = { "Content-Type": "application/json" };

function jsonResponse(body: unknown, status: number, headers: HeadersInit = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...jsonHeaders, ...headers } });
}

function requiredEnv(name: string) {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Missing server configuration: ${name}`);
  return value;
}

Deno.serve(async (request) => {
  const appBaseUrl = Deno.env.get("APP_BASE_URL");
  const origin = request.headers.get("origin");
  let allowedOrigin = "";
  if (appBaseUrl) {
    try {
      allowedOrigin = new URL(appBaseUrl).origin;
    } catch {
      console.error("APP_BASE_URL is not a valid URL.");
    }
  }
  const corsHeaders = {
    "Access-Control-Allow-Origin": origin && origin === allowedOrigin ? origin : allowedOrigin,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };

  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return jsonResponse({ error: "Method not allowed." }, 405, corsHeaders);
  if (allowedOrigin && origin && origin !== allowedOrigin) return jsonResponse({ error: "Origin is not allowed." }, 403, corsHeaders);

  const authorization = request.headers.get("Authorization");
  if (!authorization?.startsWith("Bearer ")) return jsonResponse({ error: "Authentication required." }, 401, corsHeaders);

  let supabaseUrl: string;
  let anonKey: string;
  let serviceRoleKey: string;
  let stripeSecretKey: string;
  let checkoutBaseUrl: string;
  try {
    supabaseUrl = requiredEnv("SUPABASE_URL");
    anonKey = requiredEnv("SUPABASE_ANON_KEY");
    serviceRoleKey = requiredEnv("SUPABASE_SERVICE_ROLE_KEY");
    stripeSecretKey = requiredEnv("STRIPE_SECRET_KEY");
    checkoutBaseUrl = requiredEnv("APP_BASE_URL");
  } catch (error) {
    console.error("Checkout server configuration is incomplete.", error);
    return jsonResponse({ error: "Payment checkout is not configured." }, 503, corsHeaders);
  }
  let checkoutOrigin: URL;
  try {
    checkoutOrigin = new URL(checkoutBaseUrl);
  } catch {
    return jsonResponse({ error: "Payment checkout is not configured correctly." }, 503, corsHeaders);
  }
  if (
    checkoutOrigin.origin !== checkoutBaseUrl.replace(/\/+$/, "")
    || (checkoutOrigin.protocol !== "https:" && checkoutOrigin.hostname !== "localhost" && checkoutOrigin.hostname !== "127.0.0.1")
  ) {
    return jsonResponse({ error: "Payment checkout is not configured correctly." }, 503, corsHeaders);
  }

  let payload: { courseId?: unknown };
  try {
    payload = await request.json();
  } catch {
    return jsonResponse({ error: "Request body must be valid JSON." }, 400, corsHeaders);
  }
  if (typeof payload.courseId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.courseId)) {
    return jsonResponse({ error: "A valid courseId is required." }, 400, corsHeaders);
  }

  const authClient = createClient(supabaseUrl, anonKey, { auth: { persistSession: false } });
  const { data: userData, error: userError } = await authClient.auth.getUser(authorization.slice(7));
  if (userError || !userData.user) return jsonResponse({ error: "Authentication failed." }, 401, corsHeaders);

  const serviceClient = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { data: profile, error: profileError } = await serviceClient
    .from("profiles")
    .select("account_status")
    .eq("id", userData.user.id)
    .single();
  if (profileError || !profile || profile.account_status !== "active") {
    return jsonResponse({ error: "This account cannot make purchases." }, 403, corsHeaders);
  }

  const { data: course, error: courseError } = await serviceClient
    .from("courses")
    .select("id,slug,title,price,discounted_price,currency,published")
    .eq("id", payload.courseId)
    .eq("published", true)
    .single();
  if (courseError || !course) return jsonResponse({ error: "Course not found." }, 404, corsHeaders);
  const checkoutPrice = course.discounted_price ?? course.price;
  if (
    !Number.isInteger(course.price) || course.price <= 0
    || (course.discounted_price !== null
      && (!Number.isInteger(course.discounted_price) || course.discounted_price <= 0 || course.discounted_price >= course.price))
    || !/^[a-z]{3}$/.test(course.currency)
  ) {
    return jsonResponse({ error: "Course pricing is not configured correctly." }, 422, corsHeaders);
  }

  const { data: existingEnrollment, error: enrollmentError } = await serviceClient
    .from("enrollments")
    .select("id")
    .eq("learner_id", userData.user.id)
    .eq("course_id", course.id)
    .eq("status", "active")
    .maybeSingle();
  if (enrollmentError) {
    console.error("Could not check existing enrollment", enrollmentError);
    return jsonResponse({ error: "Unable to verify course access." }, 500, corsHeaders);
  }
  if (existingEnrollment) return jsonResponse({ error: "You already have access to this course." }, 409, corsHeaders);

  const { data: order, error: orderError } = await serviceClient
    .from("orders")
    .insert({
      learner_id: userData.user.id,
      course_id: course.id,
      amount: checkoutPrice,
      currency: course.currency,
      status: "pending",
    })
    .select("id")
    .single();
  if (orderError || !order) {
    console.error("Could not create pending checkout order", orderError);
    return jsonResponse({ error: "Unable to start checkout." }, 500, corsHeaders);
  }

  const form = new URLSearchParams({
    mode: "payment",
    "line_items[0][price_data][currency]": course.currency,
    "line_items[0][price_data][unit_amount]": String(checkoutPrice),
    "line_items[0][price_data][product_data][name]": course.title,
    "line_items[0][quantity]": "1",
    "client_reference_id": order.id,
    "metadata[order_id]": order.id,
    "metadata[learner_id]": userData.user.id,
    "metadata[course_id]": course.id,
    "success_url": `${checkoutOrigin.origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
    "cancel_url": `${checkoutOrigin.origin}/courses/${course.slug || course.id}?checkout=cancelled`,
  });

  let stripeResponse: Response;
  try {
    stripeResponse = await fetch("https://api.stripe.com/v1/checkout/sessions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${stripeSecretKey}`,
        "Content-Type": "application/x-www-form-urlencoded",
        "Idempotency-Key": `magnethub-order-${order.id}`,
      },
      body: form,
    });
  } catch (error) {
    const { error: failOrderError } = await serviceClient.from("orders").update({ status: "failed" }).eq("id", order.id);
    if (failOrderError) console.error("Unable to mark failed checkout order", failOrderError);
    console.error("Stripe Checkout request failed.", error);
    return jsonResponse({ error: "Payment checkout could not be created." }, 502, corsHeaders);
  }
  let stripeSession: { id?: string; url?: string; error?: { type?: string } };
  try {
    stripeSession = await stripeResponse.json();
  } catch (error) {
    const { error: failOrderError } = await serviceClient.from("orders").update({ status: "failed" }).eq("id", order.id);
    if (failOrderError) console.error("Unable to mark failed checkout order", failOrderError);
    console.error("Stripe Checkout returned an unreadable response.", error);
    return jsonResponse({ error: "Payment checkout could not be created." }, 502, corsHeaders);
  }
  if (!stripeResponse.ok || typeof stripeSession.url !== "string") {
    const { error: failOrderError } = await serviceClient.from("orders").update({ status: "failed" }).eq("id", order.id);
    if (failOrderError) console.error("Unable to mark failed checkout order", failOrderError);
    console.error("Stripe Checkout session creation failed", stripeSession.error?.type ?? stripeResponse.status);
    return jsonResponse({ error: "Payment checkout could not be created." }, 502, corsHeaders);
  }

  const { error: saveSessionError } = await serviceClient
    .from("orders")
    .update({ stripe_checkout_session_id: stripeSession.id })
    .eq("id", order.id)
    .eq("status", "pending");
  if (saveSessionError) {
    console.error("Could not associate Stripe session with order", saveSessionError);
    return jsonResponse({ error: "Checkout could not be finalized. Please retry." }, 500, corsHeaders);
  }

  return jsonResponse({ url: stripeSession.url }, 200, corsHeaders);
});
