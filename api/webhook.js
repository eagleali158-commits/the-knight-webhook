export default async function handler(req, res) {
  const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN || "the_knight_2025";

  // 1. خطوة التحقق من ميتا (GET)
  if (req.method === "GET") {
    const mode = req.query["hub.mode"];
    const token = req.query["hub.verify_token"];
    const challenge = req.query["hub.challenge"];

    if (mode === "subscribe" && token === VERIFY_TOKEN) {
      console.log("Webhook verified successfully!");
      return res.status(200).send(challenge);
    } else {
      return res.status(403).send("Forbidden");
    }
  }

  // 2. استقبال رسائل الواتساب (POST)
  if (req.method === "POST") {
    const body = req.body;
    console.log("Incoming Webhook:", JSON.stringify(body, null, 2));

    // الرد السريع بـ 200 عشان ميتا متعتبرش الرسالة فشلت
    return res.status(200).send("EVENT_RECEIVED");
  }

  return res.status(405).send("Method Not Allowed");
}
