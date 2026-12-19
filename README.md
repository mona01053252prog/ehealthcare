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
frontend/                   React SPA (kiosk, dashboard, tiếp tân, bác sĩ, quầy thuốc, quản trị)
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

Để thêm bộ hồ sơ bệnh nhân mẫu (bao gồm thông tin liên hệ, bảo hiểm, hạn thẻ và sức khỏe), chạy API ít nhất một lần trước để tạo schema và danh mục, sau đó mở `database/sample-patients.sql` trong MySQL Workbench và thực thi. Script thêm 16 thẻ `BH1001`–`BH1016`, có cả thẻ hết hạn và không thời hạn; chạy lại không tạo trùng dữ liệu. Muốn thêm khoảng 200 hồ sơ tổng hợp khác, thực thi `database/sample-patients-200.sql`; mã thẻ theo dải `BH0008`–`BH0207`, tên mẫu không kèm số thứ tự. Có thể chạy lại để chuẩn hóa tên cho hồ sơ mẫu cũ, không tạo trùng bệnh nhân. Script cũng đổi mã từ phiên bản cũ `BH2001`–`BH2200` sang mã mới khi số điện thoại khớp dữ liệu mẫu, vẫn giữ nguyên lịch sử liên quan.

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

| Vai trò | Tên đăng nhập / Mã thẻ | Mật khẩu / PIN |
|---|---|---|
| Quản trị | `NV001` | `12345678` |
| Quầy thuốc/Thu ngân | `NV002` | `12345678` |
| Bác sĩ | `NV003` … `NV012` | `12345678` |
| Tiếp tân | `NV013` | `12345678` |
| Bệnh nhân (Cổng bệnh nhân) | `BH0001` … `BH0006` (hoặc bất kỳ hồ sơ nào) | PIN mặc định: `000000` |

> Đây là tài khoản dùng chung cho đồ án demo. API đồng bộ lại tài khoản nhân viên demo và gán PIN mặc định `000000` cho các hồ sơ bệnh nhân chưa có PIN mỗi lần khởi động khi `Database:SeedDemo` bật. Không dùng các mật khẩu này hoặc `Jwt:Key` mẫu khi triển khai thật.

Sau khi đăng nhập, nhân viên được đưa đến phân hệ đúng vai trò (Tiếp tân → `/reception`, Bác sĩ → `/doctor`, Thu ngân → `/cashier`, Quản trị → `/admin` + `/dashboard`). Tiếp tân có thể tạo/tra cứu hồ sơ, cập nhật thông tin và chỉ số sức khỏe (mỗi lần thêm thành bản ghi lịch sử mới), in/tải **Thẻ QR** (`EHC:BHxxxx`), **Đặt lại PIN (`000000`)** khi bệnh nhân quên PIN (sau khi xác minh giấy tờ trực tiếp), xem lịch sử khám và cấp số cho bác sĩ đang trực; bác sĩ xem huyết áp cùng các chỉ số sức khỏe và ghi lời dặn trên phiếu khám; quầy thuốc phát thuốc, thu tiền và in biên lai; quản trị viên cấu hình danh mục, lịch trực, bệnh nhân và tài khoản. Mã thẻ bệnh nhân mới được tự cấp theo dạng `BH0001`, ưu tiên số nhỏ nhất chưa được sử dụng.

Trên giao diện công khai (`/` và `/appointments`), bệnh nhân bấm nút **Hồ sơ & Thẻ QR** ở góc trên (hoặc đăng nhập tại `/appointments`) bằng **Mã bệnh nhân + Mã PIN 6 số** (mặc định `000000`) để xem thông tin cá nhân, tải/in thẻ QR tĩnh (`EHC:BHxxxx` — chỉ chứa mã định danh, không nhúng thông tin cá nhân hay sức khỏe), theo dõi số thứ tự đang chờ, xem lịch sử đơn thuốc, đổi PIN và đặt/hủy lịch khám trực tuyến trong 7 ngày tới. Khi đến viện, bệnh nhân quét trực tiếp mã QR tại `/kiosk` (máy quét USB như bàn phím, camera hoặc chọn file ảnh QR `.png` vừa tải). Nếu quên cả mã lẫn PIN/QR, bệnh nhân liên hệ Tiếp tân để xác minh trực tiếp; hệ thống không mở tra cứu công khai chỉ bằng mã bệnh nhân hoặc số điện thoại.

Sức chứa mặc định là 20 lượt/bác sĩ/ca, trong đó tối đa 40% dành cho lịch online; quản trị viên cấu hình sức chứa và tỷ lệ online riêng cho từng chuyên khoa. Lịch online giữ chỗ và yêu cầu cọc mô phỏng 50.000đ; khoản cọc được khấu trừ vào viện phí khi thu ngân chốt bill. Hủy trước giờ bắt đầu ca ít nhất 24 giờ được hoàn cọc mô phỏng; hủy trễ hoặc không đến sẽ mất cọc. Lượt trực tiếp có thể dùng phần sức chứa còn trống và hệ thống từ chối cấp thêm số khi ca đã đầy. Lịch online được check-in tại tiếp tân trong ca đã đặt; lịch chưa check-in tự chuyển sang **Không đến** sau giờ kết thúc ca, dữ liệu lịch sử không bị xóa. Hệ thống tự chuyển lượt chờ chưa khám (kể cả lượt đã gọi nhưng chưa lập phiếu khám) sang bác sĩ khác cùng chuyên khoa đang trực khi ca cũ kết thúc, nếu ca mới còn sức chứa; lượt cũ được lưu trạng thái **Đã chuyển** và liên kết với lượt mới. Lượt đang có phiếu khám không bị chuyển. Mã nhập không phân biệt dạng `BH50`/`BH0050`; nếu chưa có mã chuẩn, hệ thống còn tra cứu mã cũ `BH2050` để tương thích dữ liệu mẫu trước đây.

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
