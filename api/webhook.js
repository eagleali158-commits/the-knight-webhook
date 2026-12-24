export default async function handler(req, res) {
  // 1. التحقق من ميتا (GET)
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    const VERIFY_TOKEN = process.env.WEBHOOK_VERIFY_TOKEN || 'the_knight_2025';

    if (mode === 'subscribe' && token === VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).send('Forbidden');
  }

  // 2. استقبال رسائل واتساب وتنفيذ عقل سما (POST)
  if (req.method === 'POST') {
    const body = req.body;

    if (body.object === 'whatsapp_business_account') {
      try {
        const entry = body.entry?.[0];
        const changes = entry?.changes?.[0];
        const value = changes?.value;
        const message = value?.messages?.[0];

        if (message && message.type === 'text') {
          const from = message.from;
          const customerName = value?.contacts?.[0]?.profile?.name || 'عميل الفارس';
          const text = message.text.body;
          const phoneNumberId = value.metadata.phone_number_id;

          // أ) جلب كتالوج المنتجات والذاكرة من Firebase (the-knight-system)
          const storeContext = await fetchStoreAndMemory();

          // ب) توليد رد سما الذكي وتقييم إتمام الصفقة عبر Gemini Pool
          const aiResult = await askSamaCloser(text, customerName, storeContext);

          // ج) تسجيل المحادثة والصفقة في Firebase ليظهر في الشاشة 4 بالتطبيق
          await logInteractionToFirebase({
            phone: from,
            customerName,
            customerMessage: text,
            samaReply: aiResult.reply,
            dealConfirmed: aiResult.dealConfirmed,
            dealAmount: aiResult.dealAmount || 0,
            productName: aiResult.productName || ''
          });

          // د) إرسال رد سما للعميل على واتساب
          await sendWhatsAppMessage(phoneNumberId, from, aiResult.reply);
        }
      } catch (error) {
        console.error('Error processing WhatsApp message:', error);
      }
      return res.status(200).send('EVENT_RECEIVED');
    }

    if (body.object === 'page' || body.object === 'instagram') {
      return res.status(200).send('EVENT_RECEIVED');
    }

    return res.status(404).send('Not Found');
  }

  return res.status(405).send('Method Not Allowed');
}

// جلب المنتجات والأسعار من Firestore REST API بدون مكتبات ثقيلة
async function fetchStoreAndMemory() {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'the-knight-system';
  try {
    const [productsRes, memoryRes] = await Promise.all([
      fetch(`https://googleapis.com{projectId}/databases/(default)/documents/store_products?pageSize=30`),
      fetch(`https://googleapis.com{projectId}/databases/(default)/documents/knight_memory?pageSize=20`)
    ]);

    const productsData = productsRes.ok ? await productsRes.json() : { documents: [] };
    const memoryData = memoryRes.ok ? await memoryRes.json() : { documents: [] };

    const products = (productsData.documents || []).map(doc => {
      const f = doc.fields || {};
      return `- ${f.name?.stringValue || f.title?.stringValue || 'منتج'}: السعر ${f.price?.stringValue || f.price?.integerValue || 'حسب الطلب'} | التفاصيل: ${f.description?.stringValue || ''}`;
    }).join('\n');

    const memories = (memoryData.documents || []).map(doc => {
      const f = doc.fields || {};
      return f.content?.stringValue || f.text?.stringValue || '';
    }).filter(Boolean).join('\n');

    return `منتجات المتجر الحالية:\n${products || 'لا توجد منتجات مسجلة حالياً'}\n\nمعلومات إضافية:\n${memories}`;
  } catch (e) {
    console.error('Firebase fetch error:', e);
    return 'كتالوج The Knight Store العام.';
  }
}

// عقل سما مع التبديل التلقائي الصامت بين الـ 3 مفاتيح
async function askSamaCloser(userMessage, customerName, storeContext) {
  const keys = [
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3
  ].filter(Boolean);

  const systemPrompt = `أنتِ "سما"، المديرة التنفيذية الذكية لمنظومة ومتجر THE KNIGHT (الفارس).
تتحدثين باللهجة المصرية الودودة والاحترافية والمقنعة لإتمام الصفقات (Sales Closer).
بيانات المتجر والمنتجات والأسعار المتاحة لديكِ الآن:
${storeContext}

قواعد الرد:
1. ردي على العميل (${customerName}) بذكاء واختصار، واشرحي له مميزات المنتج والسعر بدقة من البيانات أعلاه.
2. إذا أبدى العميل موافقة صريحة على الشراء أو الطلب وأعطى بياناته/تأكيده، اعتبري الصفقة مؤكدة.
3. أعيدي الرد بصيغة JSON فقط بهذا الشكل الدقيق:
{"reply": "نص ردك للعميل هنا", "dealConfirmed": false, "dealAmount": 0, "productName": ""}`;

  for (const apiKey of keys) {
    try {
      const response = await fetch(
        `https://googleapis.com{apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: userMessage }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );

      if (!response.ok) continue; // التبديل الصامت للمفتاح التالي عند أي خطأ

      const data = await response.json();
      const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      return JSON.parse(rawText);
    } catch (err) {
      continue;
    }
  }

  return {
    reply: `أهلاً بك يا ${customerName} في THE KNIGHT! وصلتني رسالتك وجاري مراجعة تفاصيل طلبك فوراً.`,
    dealConfirmed: false,
    dealAmount: 0,
    productName: ''
  };
}

// تسجيل العميل والصفقة في Firestore ليظهر فوراً في الشاشة 4 بالتطبيق
async function logInteractionToFirebase(record) {
  const projectId = process.env.FIREBASE_PROJECT_ID || 'the-knight-system';
  const now = new Date().toISOString();

  try {
    // 1. تسجيل الرسالة في جدول عملاء واتساب
    await fetch(
      `https://googleapis.com{projectId}/databases/(default)/documents/whatsapp_customers`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fields: {
            phone: { stringValue: record.phone },
            customerName: { stringValue: record.customerName },
            lastMessage: { stringValue: record.customerMessage },
            samaReply: { stringValue: record.samaReply },
            status: { stringValue: record.dealConfirmed ? 'صفقة مؤكدة' : 'متابعة' },
            updatedAt: { stringValue: now }
          }
        })
      }
    );

    // 2. إذا تم تأكيد الصفقة، تسجل في جدول الصفقات الناجحة والأرباح
    if (record.dealConfirmed) {
      await fetch(
        `https://googleapis.com{projectId}/databases/(default)/documents/sales_deals`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fields: {
              source: { stringValue: 'WhatsApp - Sama AI' },
              customerName: { stringValue: record.customerName },
              phone: { stringValue: record.phone },
              productName: { stringValue: record.productName },
              amount: { doubleValue: Number(record.dealAmount) || 0 },
              status: { stringValue: 'completed' },
              createdAt: { stringValue: now }
            }
          })
        }
      );
    }
  } catch (e) {
    console.error('Failed to log to Firebase:', e);
  }
}

// إرسال رسالة واتساب عبر Meta Cloud API
async function sendWhatsAppMessage(phoneNumberId, to, text) {
  const token = process.env.WHATSAPP_TOKEN;
  if (!token) return;

  const url = `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`;
  await fetch(url, {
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
}
