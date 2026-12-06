# QUY TẮC PHÁT TRIỂN SITE PROJECT (DÙNG TREECRAFT CORE SUBMODULE)

> Áp dụng bắt buộc cho mọi Developer & AI Agent khi xây dựng component EJS trong dự án Site sử dụng `core/` (Git Submodule của Treecraft CMS).

## 1. Bắt buộc dùng hàm `cmsUtils.js` để đọc giá trị Field
**TUYỆT ĐỐI KHÔNG** truy cập trực tiếp `fields.xxx` hoặc `fields['xxx']` trong các file `views/components/*.ejs` và `views/partials/*.ejs`.

Mọi component EJS đều được `SiteRenderer` tự động inject sẵn bộ hàm chuẩn từ `core/src/utils/cmsUtils.js` (đã tự động bind theo cả Page Fields lẫn Datasource của Rendering):

| Loại Field | Hàm bắt buộc sử dụng | Ví dụ |
| :--- | :--- | :--- |
| Text, Multi-Line, Slug, Time, Droplist, Radio, Color, Icon, Datasource | `GetString(name, fallback)` | `<%= GetString('HeroTitle', 'Mặc định') %>` |
| **Rich Text** *(async)* | **`await GetRichText(name)`** | `<% const body = await GetRichText('Body'); %><%- body %>` |
| Number, Range Slider | `GetInt(name, 0)` | `<%= GetInt('SortOrder', 0) %>` |
| Currency, Percentage, Float | `GetFloat(name, 0)` | `<%= GetFloat('Price', 0) %>` |
| Checkbox, Toggle Switch | `GetBool(name, false)` | `<% if (GetBool('IsFeatured')) { ... } %>` |
| Date, Date Time | `GetDate(name)` | `<% const d = GetDate('PublishDate'); %>` |
| Image, File Attachment | `GetImage(name, '')` | `<img src="<%= GetImage('Banner') %>" />` |
| Gallery | `GetGallery(name)` | `<% GetGallery('Photos').forEach(p => { ... }) %>` |
| Video Embed | `GetVideoEmbed(name)` | `<iframe src="<%= GetVideoEmbed('VideoUrl') %>"></iframe>` |
| External Link | `GetExternalLink(name)` | `<% const cta = GetExternalLink('CtaLink'); %>` |
| Checkbox List, Tag Input | `GetList(name)` | `<% GetList('Tags').forEach(t => { ... }) %>` |
| Date Range, Field Group, Geo, Key-Value, JSON | `GetJson(name, {})` | `<% const geo = GetJson('Location', {}); %>` |
| Repeater | `GetRepeater(name)` | `<% GetRepeater('Faqs').forEach(r => { ... }) %>` |
| **Multilist** *(async)* | **`await GetMultipleList(name)`** | `<% const list = await GetMultipleList('RelatedItems'); %>` |
| Đọc field trên item con (trong vòng lặp Multilist/Repeater) | `cms.GetString(item, name)` | `<%= cms.GetString(card, 'CardTitle') %>` |

## 2. Kiểm tra tuân thủ tự động (Chặn cứng trước khi Commit / CI)
Chạy lệnh sau trước khi push code (exit code `1` nếu phát hiện truy cập thô `fields.xxx` hoặc quên `await`):
```bash
node core/src/scripts/check-cms-helpers.js ./views
```

## 3. Tài liệu trực quan
Mở **`/admin/guide/fields-setup`** trên môi trường Admin để xem hướng dẫn thiết lập và copy code EJS chuẩn cho toàn bộ 33 Custom Fields.
