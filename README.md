# مو مننا 🌙

لعبة اجتماعية جماعية مستوحاة من ألعاب المافيا والاستنتاج والخداع. يلعب الجميع معًا حول
الطاولة بينما يتولّى التطبيق دور **الراوي**: إنشاء الغرفة، توزيع الأدوار سرًّا، إدارة مراحل
الليل والنهار، التصويت، وإعلان النتائج — فلا يحتاج أي لاعب للخروج من اللعبة ليدير الجلسة.

> A local, multi-device social-deduction party game (Mafia-style) in Arabic. Everyone plays
> in the same room on their own phone; the app is the narrator. Built with **React + Vite +
> TypeScript** on the front end and **Firebase** (Firestore + Cloud Functions + Anonymous
> Auth) on the back end.

---

## كيف تُلعب

1. ينشئ المضيف غرفة ويشارك **رمز الغرفة** أو **رمز QR**.
2. ينضم اللاعبون من هواتفهم (٤ لاعبين على الأقل).
3. يضبط المضيف الإعدادات: عدد فريق «مو مننا»، الأدوار الخاصة، الثيم، مدة النقاش والتصويت،
   قواعد التعادل، وكشف دور الخارج.
4. يوزّع التطبيق الأدوار عشوائيًا وسرًّا؛ يرى كل لاعب دوره على جهازه فقط.
5. **الليل**: أصحاب القدرات (المحقق، الحامي، مو مننا…) يتحركون سرًّا من أجهزتهم.
6. **النهار**: يعلن التطبيق نتائج الليل، ويبدأ النقاش بمؤقّت.
7. **التصويت**: يصوّت كل لاعب سرًّا؛ يخرج صاحب أعلى الأصوات.
8. تتكرر الجولات حتى يفوز أحد الفريقين.

### شروط الفوز

- يفوز **مننا** عند إخراج جميع أعضاء **مو مننا**.
- يفوز **مو مننا** عند بلوغ عددهم عدد بقية اللاعبين (التعادل).

---

## البنية المعمارية (لماذا Cloud Functions؟)

المضيف **لاعب أيضًا**، لذا يجب ألا تصل أدوار بقية اللاعبين إلى جهازه إطلاقًا. الحل:

- **مستندات عامة** في Firestore (`rooms/{code}` و`players/{uid}`) بلا أي أسرار — تُقرأ للجميع
  وتُبثّ تغييراتها لحظيًا عبر `onSnapshot` لمزامنة كل الأجهزة.
- **مستندات خاصة مقفلة** (`secrets`, `night_actions`, `votes`) لا يصل إليها أي عميل — قواعد
  الأمان تمنع القراءة والكتابة تمامًا.
- **كل عمليات التعديل والحسابات السرية** (توزيع الأدوار، حلّ الليل، فرز الأصوات) تجري داخل
  **Cloud Function** واحدة قابلة للاستدعاء باسم `game` بصلاحيات المشرف. حتى المضيف يستدعي
  «حلّ الليل» دون أن يرى الأدوار — الحساب يتم على الخادم.
- هوية كل لاعب هي **`uid` المصادقة المجهولة** (Anonymous Auth) — غير قابلة للانتحال لأن الدالة
  تقرأها من رمز الدخول الموثّق، لا من بيانات يرسلها العميل.

```
src/
  game/        منطق اللعبة النقي (types, roles, themes, engine) + اختبارات
  lib/         تهيئة Firebase (firebase.ts) + طبقة الواجهة البرمجية (api.ts) + الراوي الصوتي
  state/       خطّاف المزامنة اللحظية (useGame عبر onSnapshot)
  components/  QR، المؤقّت
  screens/     الشاشات ومراحل اللعب (Lobby, RoleReveal, Night, Day, Vote, ...)
functions/     Cloud Function «game» (منطق اللعبة الموثوق)
firestore.rules  قواعد أمان Firestore
firebase.json    إعداد Firestore/Functions/Hosting
tests/         اختبارات وحدة للمحرّك
```

نموذج بيانات Firestore:

```
rooms/{CODE}                     ← عام: code, status, phase, round, theme, settings, state, winner
rooms/{CODE}/players/{uid}       ← عام: name, alive, is_host, seat, acted
rooms/{CODE}/secrets/{uid}       ← مقفل: role, team, private_log
rooms/{CODE}/night_actions/{uid} ← مقفل: type, target_id, round
rooms/{CODE}/votes/{uid}         ← مقفل: target_id, round
```

---

## التشغيل محليًا

### 1. المتطلبات

- Node.js 20+
- مشروع Firebase
- Firebase CLI: `npm install -g firebase-tools`

> **ملاحظة عن الخطة:** نشر Cloud Functions يتطلّب تفعيل خطة **Blaze** (الدفع حسب الاستخدام)
> في Firebase — وهي تشمل طبقة مجانية سخية تكفي جلسات اللعب. أمّا Firestore و Anonymous Auth
> فيعملان على الخطة المجانية (Spark).

### 2. تثبيت الحزم

```bash
npm install
```

### 3. تجهيز مشروع Firebase

1. أنشئ مشروعًا في <https://console.firebase.google.com>.
2. فعّل **Firestore Database** و**Authentication → Sign-in method → Anonymous**.
3. أضف تطبيق ويب (Web app) وانسخ قيم الإعداد.
4. عدّل `.firebaserc` وضع معرّف مشروعك مكان `YOUR_FIREBASE_PROJECT_ID`.

### 4. نشر القواعد والدالة

```bash
firebase login
firebase deploy --only firestore:rules,functions
```

### 5. ضبط متغيّرات الواجهة

```bash
cp .env.example .env
```

واملأ من إعدادات تطبيق الويب في Firebase:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_STORAGE_BUCKET=YOUR_PROJECT.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
```

### 6. التشغيل

```bash
npm run dev        # وضع التطوير
npm run build      # حزمة الإنتاج
npm run preview    # معاينة حزمة الإنتاج
npm test           # اختبارات وحدة المحرّك (13 اختبارًا)
```

### اختبار شامل عبر المحاكيات (بلا سحابة)

يمكنك تشغيل جلسة كاملة (6 لاعبين، ليل، تصويت، فوز) على محاكيات Firebase محليًا دون أي نشر:

```bash
# نافذة أولى: شغّل المحاكيات
npx firebase emulators:start --only auth,firestore,functions --project mo-minna

# نافذة ثانية: شغّل الاختبار الشامل (21 تحقّقًا)
npm run e2e
```

للّعب على أجهزة متعددة في نفس الشبكة، شغّل `npm run dev` وافتح عنوان **Network** على كل هاتف،
أو انشر الواجهة على Firebase Hosting:

```bash
npm run build && firebase deploy --only hosting
```

---

## الأدوار

| الدور | الفريق | القدرة الليلية |
|------|--------|----------------|
| مننا | مننا | لا شيء — النقاش والتصويت |
| مو مننا | مو مننا | يتفقون على إخراج لاعب كل ليلة |
| المحقق | مننا | يكشف انتماء لاعب واحد |
| الحامي | مننا | يحمي لاعبًا من الإخراج الليلي |
| المراقب | مننا | يحصل على معلومة عن الجولة |
| المضلل | مو مننا | يقلب نتيجة تحقيق المحقق |
| المحايد | محايد | هدف خاص للبقاء |

## الثيمات

الكلاسيكي 🌙 · المدينة 🏙️ · الشركة 🏢 · السفينة 🚢 · محطة الفضاء 🛰️ — يغيّر كل ثيم أسماء
الفرق والشخصيات والسرد.

---

## ملاحظات ومجال التوسّع

- المضيف يقود انتقال المراحل (يضغط «حلّ الليل» / «أظهر النتيجة») مع بقاء الحساب على الخادم.
- الأدوار المفعّلة بالكامل: مننا، مو مننا، المحقق، الحامي، المضلل. المراقب والمحايد مُعرّفان
  في البيانات كأساس للتوسّع.
- العناصر المساعدة (الحماية، كشف الهوية، إعادة التصويت…) والإحصائيات التاريخية نقاط توسّع
  لاحقة مبنية على نفس البنية.
