# eHealthCare – Hệ thống khám bệnh và phát thuốc

Đồ án Công nghệ Phần mềm – Nhóm 7 (lớp 69CS2).

| Phần | Công nghệ |
|---|---|
| Backend | ASP.NET Core Web API (C#), .NET 8 LTS, Entity Framework Core 8 |
| CSDL | MySQL 8 (quản lý bằng MySQL Workbench), provider Pomelo |
| Frontend | React + Vite + TypeScript + Tailwind CSS v4 + shadcn/ui |
| Tức thời | SignalR (`/hubs/queue`, sự kiện `queueUpdated`) |
| Quét thẻ | Máy quét hoạt động như bàn phím → ô nhập mã thẻ + phím tắt giả lập |
| Mã nguồn | Git + GitHub |

## Cấu trúc

```
backend/EHealthCare.Api     Web API, EF Core, SignalR, migrations, seed demo
backend/EHealthCare.Tests   xUnit: công thức viện phí, xưng hô, ca trực qua đêm
frontend/                   React SPA (kiosk, màn hình gọi số, bác sĩ, quầy thuốc, quản trị)
```

## Chạy thử

### 1. MySQL
Tạo mật khẩu/kết nối của bạn trong file **`backend/EHealthCare.Api/appsettings.Local.json`** (đã gitignore):

```json
{
  "ConnectionStrings": {
    "Default": "Server=localhost;Port=3306;Database=ehealthcare;User=root;Password=MAT_KHAU_CUA_BAN;CharSet=utf8mb4"
  }
}
```

Không cần tạo bảng thủ công: lần chạy đầu API tự tạo database `ehealthcare`, áp dụng migration và nạp dữ liệu demo. Mở MySQL Workbench để xem database này.

### 2. Backend
```powershell
cd backend\EHealthCare.Api
dotnet run --urls http://localhost:5080
```
Swagger: http://localhost:5080/swagger

### 3. Frontend
```powershell
cd frontend
npm install
npm run dev
```
Mở http://localhost:5173 (Vite tự proxy `/api` và `/hubs` sang backend; đổi đích bằng biến `VITE_API_TARGET`).

## Tài khoản demo

| Vai trò | Tên đăng nhập | Mật khẩu |
|---|---|---|
| Quản trị | `admin` | `admin123` |
| Bác sĩ | `bacsi1` … `bacsi10` | `bacsi123` |
| Quầy thuốc/Thu ngân | `thungan` | `thungan123` |

> Chỉ dùng cho demo. Đổi mật khẩu và `Jwt:Key` khi triển khai thật.

Thẻ demo: `BH0001`…`BH0006` (BH0007 là thẻ hết hạn). Bác sĩ thứ nhất mỗi chuyên khoa trực Sáng/Chiều/Khuya, bác sĩ thứ hai trực Trưa/Chiều/Tối; lịch 14 ngày tới tự được xếp, nên lúc nào cũng có bác sĩ trực.

## Kịch bản demo (3 cửa sổ trình duyệt)

1. `/display` – màn hình số đang khám (tự cập nhật).
2. `/kiosk` – bấm **Alt+1** (hoặc gõ `BH0001` + Enter) để giả lập quét thẻ → chọn chuyên khoa → chọn bác sĩ → nhận số. Số người chờ trên `/display` tăng ngay.
3. `/login` → `bacsi1`: bấm **Gọi số tiếp theo** → số đang khám trên `/display` và `/kiosk` đổi tức thời. Lập phiếu khám + đơn thuốc.
4. `/login` → `thungan`: nhập mã phiếu (hoặc mã thẻ) → phát thuốc → thu tiền → in biên lai.

> Bác sĩ cần đúng ca trực lúc demo; xem/chỉnh ở tab **Lịch trực** trong trang quản trị.

## Quy tắc nghiệp vụ đã cài (theo CRS/RA)

- **Xưng hô**: <18 Em; 18–59 Anh/Chị; ≥60 Ông/Bà.
- **Số thứ tự**: riêng theo bác sĩ + ca + ngày trực, tăng dần từ 1; unique index chống trùng khi nhiều máy lấy số cùng lúc; mỗi bệnh nhân chỉ có 1 số đang chờ.
- **Số người chờ** = số trạng thái *Chờ*; **số đang khám** = số trạng thái *Đang khám*.
- **Viện phí**: tổng = tiền khám + Σ(đơn giá × SL); BH chi trả = min(tổng × tỷ lệ, trần); bệnh nhân đóng = tổng − chi trả.
- **Ca trực** lưu trong DB (thêm/sửa/xóa không cần sửa code), hỗ trợ ca qua đêm (Khuya 22:00–06:00).
- Mở rộng đã làm: thẻ hết hạn/không tồn tại, không có bác sĩ trực, bỏ qua bệnh nhân vắng, phiếu không thuốc, phiếu đã thanh toán, lịch sử khám, màn hình gọi số, cảnh báo hết ca còn người chờ, phân hệ quản trị.

## Git / GitHub

```powershell
git add .
git commit -m "feat: eHealthCare initial"
git branch -M main
git remote add origin https://github.com/<user>/<repo>.git
git push -u origin main
```

## Lệnh hữu ích

```powershell
dotnet test backend\EHealthCare.Tests
dotnet ef migrations add TenMigration --project backend\EHealthCare.Api
dotnet ef database update --project backend\EHealthCare.Api
```
