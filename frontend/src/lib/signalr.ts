import { useEffect, useRef } from "react";
import { HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";

/**
 * Lắng nghe sự kiện "queueUpdated" từ SignalR. Mỗi khi bác sĩ gọi số hoặc có người lấy số,
 * `onUpdate` được gọi để màn hình tải lại số đang khám / số người chờ.
 * Khi mất kết nối rồi nối lại, cũng gọi `onUpdate` để đồng bộ.
 */
export function useQueueUpdates(onUpdate: () => void) {
  const cb = useRef(onUpdate);
  cb.current = onUpdate;

  useEffect(() => {
    const conn = new HubConnectionBuilder()
      .withUrl("/hubs/queue")
      .withAutomaticReconnect()
      .configureLogging(LogLevel.Warning)
      .build();
    conn.on("queueUpdated", () => cb.current());
    conn.onreconnected(() => cb.current());
    let cancelled = false;
    conn.start().catch(() => {
      /* sẽ tự thử lại khi tải lại trang; dữ liệu vẫn tải được bằng API */
    });
    // Dự phòng: tự làm mới mỗi 30 giây phòng khi mất kết nối âm thầm
    const timer = setInterval(() => {
      if (!cancelled && conn.state !== HubConnectionState.Connected) cb.current();
    }, 30000);
    return () => {
      cancelled = true;
      clearInterval(timer);
      conn.stop();
    };
  }, []);
}
