# Quản Lý Môi Trường & Chốt Chặn `dbGuard`

Để ngăn chặn tuyệt đối rủi ro vô tình xóa hoặc ghi đè dữ liệu Production khi đang lập trình trên máy cá nhân, Treecraft CMS áp dụng cơ chế phân tách môi trường và chốt chặn **dbGuard**.

---

## 1. Phân Tách Ba Môi Trường

| Môi trường (`APP_ENV`) | Nguồn Database | Quy tắc vận hành |
| :--- | :--- | :--- |
| **`development`** | MongoDB Local Docker (`127.0.0.1:27017`) | Cho phép seed, reset dữ liệu, debug chi tiết. |
| **`staging`** | MongoDB Staging / Cloud riêng biệt | Chạy kiểm thử UAT, yêu cầu Basic Auth bảo vệ. |
| **`production`** | MongoDB Atlas / Cluster Production | Hiệu năng tối đa, bật Render Cache, khóa mọi lệnh phá hủy dữ liệu. |

---

## 2. Cơ Chế Bảo Vệ `dbGuard`

![Cơ chế bảo vệ 3 lớp của dbGuard](/images/diagrams/dbguard-layers.svg)

*Hình: 3 lớp chốt chặn an toàn ngăn chặn kết nối nhầm hoặc ghi đè database Production.*

Trước khi thực hiện bất kỳ kết nối hoặc thao tác ghi/xóa nào, `src/config/dbGuard.js` thực thi 3 lớp kiểm tra:
1. **Chặn kết nối Cloud từ môi trường Dev:** Nếu `APP_ENV=development` nhưng chuỗi `MONGO_URI` trỏ tới host từ xa (như `mongodb+srv://` hoặc IP ngoài `localhost/127.0.0.1`), ứng dụng sẽ **từ chối khởi động ngay lập tức**.
2. **Kiểm tra dấu vân tay môi trường (`environmentFingerprint`):** So khớp định danh môi trường lưu trong collection `settings` của database với `APP_ENV` hiện tại.
3. **Database tạm cho Kiểm thử (`_tmp_*`):** Toàn bộ bộ test tự động sử dụng `MongoMemoryServer` hoặc database có tiền tố `_tmp_`, không bao giờ chạm tới database phát triển thực tế.
