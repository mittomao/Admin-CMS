# Quy Trình Workflow & Xuất Bản (Publish)

Treecraft CMS tách biệt hoàn toàn giữa quá trình biên tập nội dung trên **Master DB** và việc phát hành ra **Web DB** để website công khai luôn ổn định.

![Quy trình Workflow và Publish](/images/diagrams/workflow-publish-flow.svg)

*Hình: Luồng chuyển trạng thái từ bản nháp Draft đến khi hiển thị công khai trên Web.*

---

## 1. Quy Trình Phê Duyệt (Workflow & Workbox)

Mỗi phiên bản ngôn ngữ của Item có thể gắn với một quy trình Workflow nhiều bước:
- **`Draft` (Bản nháp):** Biên tập viên chỉnh sửa nội dung, lưu thoải mái mà không ảnh hưởng tới trang công khai.
- **`Awaiting Approval` (Chờ duyệt):** Bấm lệnh **Submit** trong nhóm `Workflow` để gửi bài lên cấp kiểm duyệt.
- **`Approved` (Đã duyệt):** Người kiểm duyệt (Approver / Admin) vào ứng dụng **Workbox** (`/admin/workbox`) để xem xét, so sánh khác biệt (Diff) và bấm **Approve** (hoặc **Reject** kèm ghi chú trả lại).

---

## 2. Xuất Bản Nội Dung (Publishing)

Sau khi bài viết đạt trạng thái **Approved** (hoặc không gắn Workflow):
1. Chọn **Publish $\rightarrow$ Publish Item** trên thanh Ribbon (hoặc dùng **Publish Manager** `/admin/publish-manager` để xuất bản toàn site).
2. Tùy chọn:
   - **Publish Subitems:** Xuất bản cả các trang con bên dưới.
   - **Related Items:** Tự động xuất bản kèm Datasource và Media liên quan (tránh lỗi trang web bị thiếu ảnh hoặc component trống).
3. Hệ thống sao chép dữ liệu đã duyệt sang collection `items_web` và tự động làm mới **Render Cache**.
