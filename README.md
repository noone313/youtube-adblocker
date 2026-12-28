<div align="center">

# 🛡️ YT Shield — مانع إعلانات يوتيوب

**إضافة متصفح خفيفة وسريعة (Manifest V3) تمنع إعلانات يوتيوب من الجذر بدون كسر الواجهة الرئيسية أو الفيديوهات المقترحة.**

[![Release](https://img.shields.io/github/v/release/noone313/youtube-adblocker?style=for-the-badge&color=ef4444&label=Release)](https://github.com/noone313/youtube-adblocker/releases/latest)
[![Manifest](https://img.shields.io/badge/Manifest-V3-0ea5e9?style=for-the-badge)](https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3)
[![Browsers](https://img.shields.io/badge/Browsers-Chrome%20%7C%20Edge%20%7C%20Brave-22c55e?style=for-the-badge)](#التثبيت-والتشغيل)

</div>

---

## 💡 فكرة المشروع

تعتمد معظم مانعات الإعلانات التقليدية على **حظر الشبكة العشوائي (`ERR_BLOCKED_BY_CLIENT`)** أو تعديل الكائنات العامة في الصفحة بشكل يسهل على يوتيوب اكتشافه، مما يؤدي إلى ظهور رسائل المنع أو اختفاء فيديوهات الواجهة الرئيسية أو توقف الفيديو في شاشة سوداء لعدة ثوانٍ.

تم تصميم **YT Shield** ليعمل بهدوء وذكاء عبر **ثلاث طبقات متكاملة**:
1. **منع الإعلانات من الجذر** قبل وصولها إلى مشغّل الفيديو.
2. **توجيه صامت لطلبات الإعلانات** بردود فارغة صالحة (`noop`) لتفادي أخطاء الشبكة أو مهلات الانتظار.
3. **إخفاء بصري دقيق** لعناصر الإعلانات فقط بدون التأثير على شبكة الفيديوهات أو القائمة الجانبية.

---

## ⚙️ طريقة العمل (Architecture)

```mermaid
flowchart LR
    A["YouTube Page"] --> B["1. inject.js (MAIN World)"]
    A --> C["2. rules.json (DNR Redirect)"]
    A --> D["3. styles.css + content.js"]

    B -->|"تنظيف player / next / ytInitialPlayerResponse"| E["مشغّل الفيديو بدون إعلانات"]
    C -->|"تحويل pagead / ad_break / get_midroll إلى noop"| E
    D -->|"إخفاء البانرات وShorts واللوحات الإعلانية"| F["واجهة نظيفة + عداد الإعلانات"]
```

### 1. تنظيف استجابات المشغّل من الجذر (`inject.js`)
يعمل في عالم الصفحة الرئيسي (`world: "MAIN"`) عند `document_start`:
- يعترض `window.ytInitialPlayerResponse` و`ytplayer.config` ويمسح مفاتيح الإعلانات (`adPlacements`, `playerAds`, `adSlots`, `adBreakHeartbeatParams`, `adBreakParams`, `adNextParams`, `instreamAdBreak`, `daiConfig`, `adConfig`) قبل قراءتها من مشغّل يوتيوب.
- يراقب طلبات `fetch` و`XMLHttpRequest` الموجهة **حصراً** إلى `/youtubei/v1/player` و`/youtubei/v1/next`، بالإضافة إلى فحص انتقائي (`O(1)`) في `JSON.parse` للكائنات التي تحتوي حقول إعلانات المشغّل فقط — دون المساس بـ `/browse` أو قوائم الفيديوهات.

### 2. توجيه الشبكة الصامت (`rules.json` + `noop.js` + `noop.json`)
بدلاً من الحظر المباشر الذي يسبب أخطاء `ERR_BLOCKED_BY_CLIENT` أو توقف المشغّل لمدة 5 ثوانٍ، تستخدم الإضافة `declarativeNetRequest` لتحويل:
- طلبات `doubleclick.net` و`googlesyndication.com` و`googleadservices.com` و`2mdn.net` و`/pagead/` و`/api/stats/ads` و`/ptracking` إلى ملف `noop.js` فارغ.
- طلبات `/get_midroll_` و`/youtubei/v1/player/ad_break` إلى ملف `noop.json` (`{}`) صالح حتى لا يتعطل تحليل JSON في المشغّل.

### 3. الإخفاء البصري والاحتياط (`styles.css` + `content.js`)
- **`styles.css`**: يخفي إعلانات الواجهة الرئيسية (`ytd-rich-item-renderer:has(ytd-ad-slot-renderer)`)، إعلانات البحث (`ytd-search-pyv-renderer`)، إعلانات Shorts، واللوحات الجانبية (`#player-ads`, `ytd-companion-slot-renderer`, `ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-ads"]`) مع الحفاظ التام على الفيديوهات المقترحة.
- **`content.js`**: يزامن حالة التشغيل والإيقاف مع نافذة الإضافة، يغلق نوافذ التحذير تلقائياً إن ظهرت، ويعمل كخط دفاع احتياطي لتجاوز أي إعلان عابر.

### 4. واجهة التحكم والخدمة الخلفية (`popup.*` + `background.js`)
- واجهة عربية داكنة لعرض حالة الحماية، زر التشغيل/الإيقاف الفوري، وعداد الإعلانات المحظورة مع تحديث شارة الأيقونة (Badge).

---

## 📁 هيكل الملفات

| الملف | الوظيفة |
| :--- | :--- |
| `manifest.json` | إعدادات الإضافة بصيغة Manifest V3 والصلاحيات |
| `inject.js` | تنظيف بيانات الإعلانات من استجابات المشغّل (`MAIN` world) |
| `rules.json` | قواعد `declarativeNetRequest` للتوجيه الصامت |
| `noop.js` / `noop.json` | ردود فارغة صالحة لطلبات الإعلانات وفواصلها |
| `styles.css` | قواعد إخفاء البانرات وإعلانات الواجهة والـ Shorts |
| `content.js` | مزامنة الحالة، إزالة النوافذ المنبثقة، وخط الدفاع الاحتياطي |
| `background.js` | إدارة العداد، شارة الإضافة، وتفعيل/تعطيل قواعد الشبكة |
| `popup.html` / `popup.css` / `popup.js` | واجهة المستخدم المنبثقة باللغة العربية |
| `icons/` | أيقونات الإضافة بأحجام `16x16` و`48x48` و`128x128` |

---

## 🚀 التثبيت والتشغيل

### الطريقة الأولى: عبر المثبّت الجاهز (Windows `.exe`)
1. حمّل **`YT-Shield-Installer.exe`** من صفحة [Releases](https://github.com/noone313/youtube-adblocker/releases/latest).
2. شغّل الملف؛ سيستخرج الإضافة تلقائياً إلى `%LOCALAPPDATA%\YT-Shield` وينسخ المسار إلى الحافظة.
3. افتح `chrome://extensions` أو `edge://extensions`.
4. فعّل **وضع المطوّر (Developer mode)**.
5. اضغط **Load unpacked** والصق المسار.

### الطريقة الثانية: التثبيت اليدوي (من الكود المصدري)
```bash
git clone https://github.com/noone313/youtube-adblocker.git
```
ثم افتح `chrome://extensions` أو `edge://extensions`، فعّل **Developer mode**، واضغط **Load unpacked** واختر مجلد `youtube-adblocker`.
