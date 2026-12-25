# Remote Control — bàn giao source

Trạng thái: PARTIAL. Session verification hiện tại đã được user cho phép chạy checks, thay thế yêu cầu tạm hoãn cũ. Kết quả chi tiết nằm trong TASK_MONETIZATION_TIER_MATRIX.md; không dùng kết quả Governance/Themes/Schedule để thay cho kiểm chứng Remote.

## Cách dùng dự kiến
1. Đăng nhập cùng tài khoản CinePass Plus hoặc Ultra trên màn hình xem và điện thoại.
2. Mở phòng Watch Party hoặc Cinema trên màn hình, vào Điện thoại điều khiển (trong phần thêm của Cinema), chọn Tạo mã ghép.
3. Trên điện thoại mở `/remote`, nhập mã phòng và mã ghép. Mã ghép dùng một lần, hết hạn sau 2 phút.
4. Plus có phát/dừng/tua/đồng bộ; tập trước/sau chỉ khi phòng cho phép điều khiển và có tập HLS liền kề trong cùng nguồn. Ultra thêm âm lượng/tắt tiếng của màn hình. Không đổi voice.
5. Mất mạng: chờ kết nối lại hoặc chọn Kết nối lại. Lệnh đang chờ không tự gửi lại. Nếu tải lại trang trên màn hình xem, tạo mã mới và ghép lại.
6. Ngắt Remote / ghép lại xóa phiên lưu trên điện thoại. Đây là ngắt kết nối cục bộ; không phải thu hồi JWT trên server.

## Ranh giới triển khai
- Dùng URL/API Watch Party hiện có; không có dịch vụ Remote riêng. Cần cập nhật cả web và socket-server cùng đợt khi triển khai được cho phép.
- Server xác thực Firebase, ràng buộc UID + phòng + màn hình trong phiên ghép, kiểm tra gói hiện tại cho từng lệnh. Guest Pass không cấp quyền Remote.
- Remote không được gọi trực tiếp sự kiện điều khiển phòng, moderation, voice hoặc presence. Lệnh phát và chuyển tập đi qua quyền/quota của màn hình đã ghép.
- Redis tiêu thụ mã ghép bằng thao tác có điều kiện nguyên tử; cần xác minh với Redis thực trước khi coi sẵn sàng triển khai.
- Fullscreen cần thao tác trực tiếp trên thiết bị xem. Trình duyệt có thể chặn autoplay hoặc chỉnh âm lượng; không cam kết điều khiển được khi nền tảng không hỗ trợ.
- Chưa có moderation shortcuts qua Remote.

## Xác minh còn chờ
Khi được cho phép: chạy test source Remote và bộ regression liên quan, typecheck/build; kiểm tra hai tài khoản, mã sai/hết hạn, Redis nhiều worker, mất mạng/ack muộn, downgrade, quyền owner/co-host/viewer, Guest Pass, quota chuyển tập, và HLS/Cinema trên thiết bị thật. Đặc biệt kiểm tra Safari/iOS volume và autoplay.

Bổ sung source vòng đời: phiên hết hạn tự đóng cả khi mất mạng; quay lại tab kiểm tra hết hạn trước khi nối lại. Phản hồi cũ sau thu hồi quyền hoặc đóng phòng không khôi phục điều khiển. Bộ test hồi quy `tests/remote-handset-lifecycle.test.tsx` đã chạy PASS trong session verification.

## Hardening đã xác minh cục bộ
- Handset gửi expectedEpisodeId từ snapshot đã hiển thị. Server từ chối tập cũ/thiếu trước khi chọn tập liền kề; screen kiểm tra lại, rồi chuyển qua episode:change với expectedEpisodeId.
- Payload chỉ nhận type/value/expectedEpisodeId; số phải hữu hạn và trong giới hạn, mute/fullscreen phải là boolean. Không ép chuỗi sang số hoặc nhận URL/tập tùy ý.
- Memory pairing dùng helper đã test cùng logic production; sai UID/phòng không tiêu thụ mã đúng, mã hợp lệ chỉ dùng một lần. Redis giữ Lua atomic nhưng chưa chạy integration Redis.
- Bridge/player tests dùng hook và HTMLVideoElement thật trong jsdom; không thay thế kiểm tra phát video trên hai thiết bị thật.
