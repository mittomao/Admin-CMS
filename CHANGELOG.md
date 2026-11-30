# Nhật Ký Thay Đổi (Changelog)

Tất cả các thay đổi đáng chú ý của dự án Treecraft CMS sẽ được ghi nhận tại tệp này theo chuẩn [Keep a Changelog](https://keepachangelog.com/).

## [1.1.0] - 2026-11-30

### Thêm Mới (Added)
- Kích hoạt hoàn chỉnh tab **NAVIGATE** trên Ribbon Content Editor với 3 nhóm (**Write**, **Navigate**, **Search**) và 10 nút: `Save`, `Open ▾`, `Back`, `Forward`, `Up`, `Subitems ▾`, `Home`, `Favorites ▾`, `Links ▾`, `Search`.
- Collection riêng `user_preferences` (`UserPreference`) lưu trữ danh sách yêu thích (max 50) và item mở gần đây (max 20) tách biệt cho từng người dùng.
- Endpoint ngữ cảnh duy nhất `GET /api/navigate/context` tính toán quyền và số lượng badge không gây N+1 query.
- Ngăn xếp lịch sử `Back / Forward` nội bộ lưu trong `sessionStorage` (max 50 mục), đồng bộ URL bằng `replaceState` không xung đột với nút Back của trình duyệt.
- Tính năng **Links Inspector** 2 chiều (Referrers & Outgoing Links) qua `referenceService` có lọc quyền đọc `filterReadable` và phân trang.
- Panel **Tìm kiếm nâng cao** (`GET /api/search`) với 7 bộ lọc có cấu trúc, chống ReDoS và phân trang.
- Tài liệu hướng dẫn sử dụng chi tiết 7 mục cho từng nút tại `docs/guides/navigate-tab.md`.
