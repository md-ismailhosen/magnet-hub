import { createClient } from "npm:@supabase/supabase-js@2";

const encoder = new TextEncoder();
const signatureToleranceSeconds = 300;

function bytesToHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function constantTimeEqual(left: string, right: string) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }
  return difference === 0;
}

async function verifyStripeSignature(rawBody: string, signatureHeader: string, secret: string) {
  const parts = signatureHeader.split(",").map((part) => part.split("=", 2));
  const timestamp = parts.find(([key]) => key === "t")?.[1];
  const signatures = parts.filter(([key]) => key === "v1").map(([, value]) => value);
  if (!timestamp || !/^\d+$/.test(timestamp) || !signatures.length) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > signatureToleranceSeconds) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(`${timestamp}.${rawBody}`)));
  const expected = bytesToHex(digest);
  return signatures.some((signature) => constantTimeEqual(signature, expected));
}

Deno.serve(async (request) => {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const signature = request.headers.get("stripe-signature");
  if (!signature) return new Response("Missing signature", { status: 400 });

  const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SIGNING_SECRET");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!webhookSecret || !supabaseUrl || !serviceRoleKey) {
    console.error("Stripe webhook server configuration is incomplete.");
    return new Response("Webhook server configuration is incomplete.", { status: 503 });
  }

  const rawBody = await request.text();
  let validSignature = false;
  try {
    validSignature = await verifyStripeSignature(rawBody, signature, webhookSecret);
  } catch (error) {
    console.error("Stripe signature verification failed.", error);
    return new Response("Unable to verify signature.", { status: 400 });
  }
  if (!validSignature) return new Response("Invalid or expired signature.", { status: 400 });

  let event: {
    id?: string;
    type?: string;
    data?: { object?: Record<string, unknown> };
  };
  try {
    event = JSON.parse(rawBody);
  } catch {
    return new Response("Invalid event payload.", { status: 400 });
  }
  if (!event.id || !event.type) return new Response("Invalid event payload.", { status: 400 });

  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") {
    return new Response("Event received.", { status: 200 });
  }

  const session = event.data?.object;
  if (!session || session.object !== "checkout.session" || session.payment_status !== "paid") {
    return new Response("Checkout is not paid.", { status: 200 });
  }

  const metadata = session.metadata as Record<string, string> | undefined;
  const orderId = metadata?.order_id;
  const learnerId = metadata?.learner_id;
  const courseId = metadata?.course_id;
  const sessionId = session.id;
  const amount = session.amount_total;
  const currency = session.currency;
  const paymentIntent = typeof session.payment_intent === "string" ? session.payment_intent : null;

  if (
    typeof orderId !== "string"
    || typeof learnerId !== "string"
    || typeof courseId !== "string"
    || typeof sessionId !== "string"
    || typeof amount !== "number"
    || typeof currency !== "string"
  ) {
    return new Response("Checkout metadata is incomplete.", { status: 400 });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { persistSession: false } });
  const { error } = await supabase.rpc("complete_stripe_checkout", {
    p_event_id: event.id,
    p_order_id: orderId,
    p_session_id: sessionId,
    p_payment_intent_id: paymentIntent,
    p_learner_id: learnerId,
    p_course_id: courseId,
    p_amount: amount,
    p_currency: currency,
  });
  if (error) {
    console.error("Stripe checkout fulfillment failed.", error);
    return new Response("Checkout fulfillment failed; Stripe may retry.", { status: 500 });
  }

  return new Response("Checkout fulfilled.", { status: 200 });
});
