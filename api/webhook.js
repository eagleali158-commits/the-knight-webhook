export default async function handler(req, res) {
  // 1. التحقق من ميتا (GET)
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN || 'the_knight_2025';

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      console.log('WEBHOOK_VERIFIED');
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  // 2. استقبال الرسائل والتعليقات (POST)
  if (req.method === 'POST') {
    const body = req.body;

    // أ) رسائل واتساب
    if (body.object === 'whatsapp_business_account') {
      try {
        const entry = body.entry?.[0];
        const changes = entry?.changes?.[0];
        const value = changes?.value;
        const message = value?.messages?.[0];

        if (message && message.type === 'text') {
          const from = message.from; // رقم العميل
          const text = message.text.body; // نص الرسالة
          const phoneNumberId = value.metadata.phone_number_id; // معرف رقم واتساب بتاعك

          console.log(`رسالة واتساب من ${from}: ${text}`);

          // رد أميرة المبدئي (هيتطور بعدين بالذكاء الاصطناعي وFirebase)
          const replyText = `أهلاً بك في The Knight Store! وصلتني رسالتك: "${text}"، وأنا أميرة معاك لمساعدتك فوراً.`;

          await sendWhatsAppMessage(phoneNumberId, from, replyText);
        }
      } catch (error) {
        console.error('Error processing WhatsApp message:', error);
      }
      return res.status(200).send('EVENT_RECEIVED');
    }

    // ب) صفحات فيسبوك و إنستجرام (جاهزة للمرحلة الجاية)
    if (body.object === 'page' || body.object === 'instagram') {
      console.log(`تحديث من ${body.object}:`, JSON.stringify(body));
      return res.status(200).send('EVENT_RECEIVED');
    }

    return res.status(404).send('Not Found');
  }

  return res.status(405).send('Method Not Allowed');
}

// دالة إرسال رسالة واتساب
async function sendWhatsAppMessage(phoneNumberId, to, text) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) {
    console.error('Missing WHATSAPP_TOKEN environment variable');
    return;
  }

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      messaging_product: 'whatsapp',
      to: to,
      text: { body: text },
    }),
  });

  if (!response.ok) {
    const err = await response.text();
    console.error('Failed to send WhatsApp message:', err);
  }
}
