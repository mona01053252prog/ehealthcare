import { Link } from "react-router-dom";
import {
  ArrowDown,
  ArrowRight,
  BadgeCheck,
  CalendarDays,
  Check,
  ChevronRight,
  ClipboardList,
  Heart,
  HeartHandshake,
  HeartPulse,
  QrCode,
  ScanLine,
  ShieldCheck,
} from "lucide-react";
import { PatientHeaderButton } from "@/components/PatientProfileDialog";
import { usePatientAuth } from "@/patientAuth";

const steps = [
  { number: "01", title: "Nhận mã & Thẻ QR", description: "Đăng nhập bằng Mã BN + PIN (mặc định 000000) hoặc nhận thẻ QR tại quầy Tiếp tân." },
  { number: "02", title: "Quét QR tại Kiosk", description: "Đưa thẻ QR vào Kiosk để chọn chuyên khoa, bác sĩ và nhận số thứ tự." },
  { number: "03", title: "Khám và nhận đơn", description: "Theo dõi số đang gọi theo thời gian thực, vào khám và nhận chỉ định." },
  { number: "04", title: "Nhận thuốc & Thanh toán", description: "Quét thẻ tại quầy thu ngân – dược để thanh toán và nhận thuốc." },
];

export default function Home() {
  const { patient, setPortalOpen } = usePatientAuth();

  return (
    <main className="min-h-screen overflow-hidden bg-white text-slate-900">
      <header className="relative z-10 border-b border-slate-100 bg-white/95">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-5 py-4 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5" aria-label="eHealthCare - Trang chủ">
            <span className="flex size-10 items-center justify-center rounded-xl bg-teal-700 text-white shadow-sm">
              <HeartPulse className="size-5" />
            </span>
            <span className="text-xl font-bold tracking-tight text-slate-900">
              eHealth<span className="text-teal-700">Care</span>
            </span>
          </Link>

          <nav aria-label="Điều hướng chính" className="hidden items-center gap-8 text-sm font-medium text-slate-600 md:flex">
            <a className="transition hover:text-teal-700" href="#dich-vu">Dịch vụ bệnh nhân</a>
            <a className="transition hover:text-teal-700" href="#quy-trinh">Quy trình khám</a>
            <Link className="transition hover:text-teal-700" to="/display">Màn hình gọi số</Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <PatientHeaderButton />
            {!patient && (
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-teal-700 hover:text-teal-800 sm:text-sm"
              >
                Nhân viên <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
        </div>
      </header>

      <section className="relative bg-[#f2f8f7]">
        <div className="pointer-events-none absolute -left-36 top-10 size-80 rounded-full bg-teal-100/70 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.94fr_1.06fr] lg:gap-16 lg:py-24">
          <div className="home-reveal relative z-10">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-teal-100 bg-white/80 px-3.5 py-2 text-xs font-semibold tracking-wide text-teal-800 shadow-sm">
              <Heart className="size-3.5 fill-teal-600 text-teal-600" />
              CHĂM SÓC SỨC KHỎE BẰNG SỰ TẬN TÂM
            </div>
            <h1 className="max-w-xl text-4xl font-bold leading-[1.12] tracking-tight text-slate-950 sm:text-5xl lg:text-[3.55rem]">
              Mỗi lần thăm khám,
              <span className="mt-1 block text-teal-800">thêm an tâm chăm sóc.</span>
            </h1>
            <p className="mt-6 max-w-lg text-base leading-7 text-slate-600 sm:text-lg">
              Đặt lịch khám trực tuyến, lưu thẻ QR cá nhân trên điện thoại để quét nhanh tại Kiosk và theo dõi số thứ tự phòng khám theo thời gian thực.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
              <Link
                to="/appointments"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-teal-800 px-6 py-3 text-sm font-semibold text-white shadow-lg shadow-teal-900/15 transition hover:-translate-y-0.5 hover:bg-teal-900"
              >
                Đặt lịch trực tuyến <CalendarDays className="size-4" />
              </Link>
              <button
                type="button"
                onClick={() => setPortalOpen(true)}
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-teal-200 bg-white px-6 py-3 text-sm font-semibold text-teal-900 transition hover:-translate-y-0.5 hover:bg-teal-50"
              >
                Hồ sơ & Thẻ QR của tôi <QrCode className="size-4" />
              </button>
              <Link
                to="/display"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-6 py-3 text-sm font-semibold text-slate-700 transition hover:border-teal-200 hover:text-teal-800"
              >
                Xem trạng thái lượt khám <ChevronRight className="size-4" />
              </Link>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-3 text-sm text-slate-600">
              <span className="inline-flex items-center gap-2"><ShieldCheck className="size-4 text-teal-700" /> Bảo mật hồ sơ bằng Mã BN + PIN</span>
              <span className="inline-flex items-center gap-2"><HeartHandshake className="size-4 text-teal-700" /> QR chỉ chứa mã định danh</span>
            </div>
          </div>

          <div className="home-reveal home-reveal-delay relative mx-auto w-full max-w-2xl lg:ml-auto">
            <div className="absolute -bottom-5 -left-5 h-2/3 w-2/3 rounded-[2rem] bg-teal-200/70" />
            <div className="relative h-[330px] overflow-hidden rounded-[1.8rem] bg-slate-200 shadow-2xl shadow-slate-900/15 sm:h-[440px]">
              <img
                src="https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1400&q=85"
                alt="Nhân viên y tế tận tình chăm sóc bệnh nhân"
                className="h-full w-full object-cover object-center"
                fetchPriority="high"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/50 via-transparent to-slate-950/5" />
              <div className="absolute bottom-5 left-5 right-5 flex items-end justify-between gap-4 text-white sm:bottom-7 sm:left-7 sm:right-7">
                <div>
                  <p className="text-xs font-medium uppercase tracking-[0.18em] text-white/80">Đồng hành mỗi ngày</p>
                  <p className="mt-1 text-xl font-semibold sm:text-2xl">Chăm sóc bằng sự thấu hiểu</p>
                </div>
                <span className="hidden size-12 shrink-0 items-center justify-center rounded-full bg-white/20 backdrop-blur sm:flex">
                  <HeartPulse className="size-6" />
                </span>
              </div>
            </div>
            <div className="home-float absolute -right-2 top-5 flex max-w-[220px] items-center gap-3 rounded-2xl border border-white/80 bg-white/95 p-3.5 shadow-xl shadow-slate-900/10 sm:-right-5 sm:top-10 sm:p-4">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <BadgeCheck className="size-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-slate-900">Từng bước rõ ràng</p>
                <p className="mt-0.5 text-xs text-slate-500">Từ tiếp nhận đến chăm sóc</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="dich-vu" className="scroll-reveal mx-auto max-w-7xl scroll-mt-8 px-5 py-14 sm:px-8 sm:py-20">
        <div className="mb-8 flex flex-col justify-between gap-3 sm:mb-10 sm:flex-row sm:items-end">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">Dành cho bệnh nhân</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-slate-950">Một hành trình khám thuận tiện</h2>
          </div>
          <p className="max-w-md text-sm leading-6 text-slate-600">
            Giao diện công khai chỉ hiển thị chức năng đặt lịch và theo dõi lượt khám. Hồ sơ cá nhân và mã QR được bảo vệ bằng mã PIN.
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Link
            to="/appointments"
            className="home-card group rounded-2xl border border-slate-200 bg-white p-6 transition duration-200 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition group-hover:bg-teal-800 group-hover:text-white">
              <CalendarDays className="size-5" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">Đặt lịch khám trực tuyến</h3>
            <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
              Đăng nhập bằng Mã bệnh nhân + PIN để chọn lịch trực trong 7 ngày tới.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
              Đặt lịch ngay <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </Link>

          <Link
            to="/display"
            className="home-card group rounded-2xl border border-slate-200 bg-white p-6 transition duration-200 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition group-hover:bg-teal-800 group-hover:text-white">
              <ClipboardList className="size-5" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">Theo dõi lượt khám</h3>
            <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
              Cập nhật tức thời số đang khám và số người chờ tại từng phòng khám.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
              Xem màn hình gọi số <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </Link>

          <button
            type="button"
            onClick={() => setPortalOpen(true)}
            className="home-card group rounded-2xl border border-slate-200 bg-white p-6 text-left transition duration-200 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition group-hover:bg-teal-800 group-hover:text-white">
              <QrCode className="size-5" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">Hồ sơ & Thẻ QR cá nhân</h3>
            <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
              Đăng nhập bằng Mã BN + PIN (mặc định 000000) để tải thẻ QR, xem số thứ tự và đơn thuốc.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
              Mở hồ sơ của tôi <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </button>

          <Link
            to="/kiosk"
            className="home-card group rounded-2xl border border-slate-200 bg-white p-6 transition duration-200 hover:border-teal-200 hover:shadow-xl hover:shadow-slate-900/5"
          >
            <span className="flex size-12 items-center justify-center rounded-xl bg-teal-50 text-teal-800 transition group-hover:bg-teal-800 group-hover:text-white">
              <ScanLine className="size-5" />
            </span>
            <h3 className="mt-5 text-lg font-semibold text-slate-900">Kiosk tự phục vụ tại viện</h3>
            <p className="mt-2 min-h-12 text-sm leading-6 text-slate-600">
              Quét mã QR hoặc thẻ bảo hiểm tại Kiosk bệnh viện để lấy số thứ tự không cần gõ mã.
            </p>
            <span className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-teal-800">
              Mở Kiosk <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </Link>
        </div>
      </section>

      <section id="quy-trinh" className="scroll-reveal scroll-mt-8 border-y border-slate-100 bg-slate-50">
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.82fr_1.18fr] lg:items-center">
          <div>
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-700">Quy trình khám</p>
            <h2 className="mt-2 max-w-md text-3xl font-bold leading-tight tracking-tight text-slate-950">
              Biết trước từng bước, an tâm hơn khi đi khám
            </h2>
            <p className="mt-4 max-w-md text-sm leading-6 text-slate-600">
              Lưu sẵn thẻ QR vào điện thoại hoặc nhận thẻ in tại quầy Tiếp tân. Nếu quên mã hoặc PIN, Tiếp tân sẽ xác minh trực tiếp và hỗ trợ cấp lại.
            </p>
            <Link to="/kiosk" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-teal-800 hover:text-teal-950">
              Trải nghiệm Kiosk quét QR <ArrowRight className="size-4" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {steps.map((step) => (
              <div key={step.number} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
                <span className="text-sm font-bold tracking-widest text-teal-700">{step.number}</span>
                <h3 className="mt-3 font-semibold text-slate-900">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="scroll-reveal mx-auto max-w-7xl px-5 py-14 sm:px-8 sm:py-20">
        <div className="grid overflow-hidden rounded-[1.75rem] bg-teal-900 text-white lg:grid-cols-[1fr_0.85fr]">
          <div className="p-7 sm:p-10 lg:p-12">
            <p className="text-sm font-semibold uppercase tracking-[0.16em] text-teal-200">Tận tâm trong từng cuộc gặp</p>
            <h2 className="mt-3 max-w-lg text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Sức khỏe của bạn xứng đáng được lắng nghe.
            </h2>
            <p className="mt-4 max-w-lg text-sm leading-7 text-teal-50/85">
              Một trải nghiệm tốt bắt đầu từ sự đón tiếp nhẹ nhàng, thông tin minh bạch và sự phối hợp chu đáo giữa các bộ phận.
            </p>
            <div className="mt-7 grid gap-3 text-sm text-teal-50 sm:grid-cols-2">
              <span className="flex items-center gap-2"><Check className="size-4 text-teal-200" /> Cấp mã QR ngay khi tạo hồ sơ</span>
              <span className="flex items-center gap-2"><Check className="size-4 text-teal-200" /> Bảo vệ hồ sơ cá nhân bằng PIN</span>
              <span className="flex items-center gap-2"><Check className="size-4 text-teal-200" /> Theo dõi lượt khám thời gian thực</span>
              <span className="flex items-center gap-2"><Check className="size-4 text-teal-200" /> Tiếp tân hỗ trợ khi quên mã / PIN</span>
            </div>
            <button
              type="button"
              onClick={() => setPortalOpen(true)}
              className="mt-8 inline-flex items-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-teal-900 transition hover:bg-teal-50"
            >
              Mở hồ sơ & Thẻ QR <ArrowRight className="size-4" />
            </button>
          </div>
          <div className="relative min-h-64 lg:min-h-full">
            <img
              src="https://images.unsplash.com/photo-1584515933487-779824d29309?auto=format&fit=crop&w=1200&q=85"
              alt="Nhân viên chăm sóc người cao tuổi với sự ân cần"
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-teal-900/30 via-transparent to-transparent lg:bg-gradient-to-l lg:from-transparent lg:via-teal-900/10 lg:to-teal-900/30" />
            <div className="absolute bottom-5 left-5 rounded-xl bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:bottom-7 sm:left-7">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <HeartHandshake className="size-4 text-teal-700" /> Chăm sóc bằng sự thấu hiểu
              </div>
            </div>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-100 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-7 text-sm sm:px-8 md:flex-row md:items-center md:justify-between">
          <Link to="/" className="flex items-center gap-2 font-bold text-slate-900">
            <HeartPulse className="size-5 text-teal-700" /> eHealthCare
          </Link>
          <p className="text-slate-500">Hệ thống khám bệnh và phát thuốc · PIN bệnh nhân demo mặc định: 000000</p>
          <div className="flex items-center gap-4">
            {!patient && (
              <Link to="/login" className="font-medium text-slate-500 hover:text-teal-800">
                Cổng nhân viên
              </Link>
            )}
            <a href="#dich-vu" className="inline-flex items-center gap-1 font-medium text-teal-800 hover:text-teal-950">
              Lên đầu trang <ArrowDown className="size-4 rotate-180" />
            </a>
          </div>
        </div>
      </footer>
    </main>
  );
}
