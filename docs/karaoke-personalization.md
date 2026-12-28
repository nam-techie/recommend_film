# Thư viện karaoke và song ca

Giao diện phòng desktop được thu gọn theo chiều cao viewport: video, thanh mic nhỏ và điều khiển luôn cạnh hàng chờ cuộn riêng. Thêm bài, bạn bè, thiết bị và cài đặt âm thanh mở khi cần; có nút toàn màn hình. Trang phòng không dùng header/footer và nút nổi của website. Giao diện đã được kiểm tra bằng Chromium headless ở 1440×900, 1366×768 và 390×844, với dữ liệu/âm thanh tổng hợp.

Đợt triển khai này giữ pilot, giới hạn bốn người/phòng và vòng đời phòng hiện tại. Chưa deploy production. Các kết quả kiểm tra ban đầu trong `karaoke-pilot.md` thuộc phiên bản cũ. Xem kết quả kiểm tra mới dưới đây.

## Dữ liệu cá nhân

`karaokeLibraries/{uid}` là vùng Firebase Admin riêng, client SDK bị từ chối đọc/ghi qua rules. API `/api/me/karaoke` xác định UID từ Firebase bearer token, không nhận UID truy cập dữ liệu từ query/body. Không kiểm tra quyền Smart Lists và không ghi watchlist phim. Luồng xóa dữ liệu tài khoản xóa luôn vùng này.

Một video có một bản ghi, URL chuẩn hóa, tên, thời điểm lưu và cờ Yêu thích. Bài có thể thuộc nhiều playlist. Bỏ tim giữ các tham chiếu playlist; xóa playlist giữ các bài còn yêu thích hoặc thuộc playlist khác. Bài không còn được lưu ở đâu được dọn để không chiếm hạn mức.

Giới hạn transaction: 500 bài, 20 playlist, 100 bài/playlist. Mọi lần sửa mang revision; xung đột trả 409 và client tải lại, không ghi đè dữ liệu tab khác. GET phân trang 50 bản ghi, cursor kèm revision để không ghép các trang từ nhiều phiên bản thư viện. Giao diện cũng hiển thị 50 bài/trang, tìm kiếm và chọn bài trên thứ tự danh sách. Chọn nhiều bài để xếp hàng được gửi trong một lệnh nguyên tử; server kiểm tra toàn bộ trước khi thêm.

`POST /api/me/karaoke/export` chỉ nhận danh sách video ID để tra trong thư viện của tài khoản hiện tại. Word được tạo tại server theo yêu cầu, chỉ có đoạn tên bài được đánh số bằng OOXML. Không có hyperlink, URL, thông tin tài khoản, phòng hay người hát. Bài chưa có tên ngoài video ID hoặc tên chứa URL phải được đổi tên/lấy lại tiêu đề. Không tải media và không kết nối Google Drive.

## Quyền trong phòng

| Thao tác | Người chọn bài | Chủ phòng |
| --- | --- | --- |
| Phát, tạm dừng, tua, qua bài | bài của mình | mọi bài |
| Bắt đầu lượt, chọn người hát cùng | bài của mình | không |
| Xóa bài chờ | bài của mình | mọi bài |
| Đổi thứ tự, trộn hàng chờ | không | có |
| Chặn mic, khóa chat, chặn khỏi phòng, đóng phòng | không | có |

Server quyết định mọi quyền (`controls`, `requireHost` trong `socket-server/karaoke.js`); giao diện chỉ ẩn nút theo cùng luật. Khung YouTube bị khóa (`inert`, `controls: 0`) với mọi người, chỉ mở khi phòng đang phát mà video trên máy đó chưa chạy, vì điện thoại có thể đòi chạm vào video và quảng cáo có nút bỏ qua riêng. Điều khiển bài của người khác được ghi vào chat.

`performance.control` tăng sau mỗi lần phát, dừng, tua. Trình phát của người hát là đồng hồ của phòng và gửi kèm số này; báo cáo mang số cũ bị bỏ qua nên không thể đảo ngược lệnh vừa ra.

Chủ phòng rời phòng, hoặc mất kết nối quá 30 giây: người vào sớm nhất lên thay. Người tạo phòng quay lại thì lấy lại quyền. Phòng vẫn đóng nếu gói Ultra của người tạo hết hạn khi họ đang ở trong phòng.

Người hát mất kết nối: dừng bài, thu hồi mọi mic, giữ lượt 30 giây. Chủ động rời hoặc bị chặn thì xóa bài đang chờ của người đó. Chặn mic người hát kết thúc lượt; chặn mic người hát cùng chỉ đưa người đó xuống.

## Chat

Dùng chung `components/ui/RoomChatPanel.tsx` với phòng phim. Mọi gói đều chat được, 200 ký tự mỗi tin, 5 tin mỗi 10 giây. Server giữ 100 tin gần nhất trong RAM, gửi khi vào phòng (`chat:history`), không nằm trong snapshot.

## Nhiều microphone

Mỗi performance có `partners` (người hát cùng) và `mics[memberId] = { authorized, revocationPending }`. Số mic chỉ bị giới hạn bởi sức chứa bốn người của phòng. Người hát mời thẳng hoặc đồng ý yêu cầu; được chọn không tự bật mic, từng người tự bật. Hát cùng cần CinePass Ultra ở cả người mời lẫn người được mời.

Mic nghe được từ lúc chuẩn bị đến hết lượt, kể cả khi tạm dừng. Đưa một người xuống có hiệu lực ngay; mic của họ giữ trạng thái đang thu hồi, server thử lại đến khi LiveKit xác nhận và không cấp thêm mic nào trong lúc đó. Mic của người đã xuống không được phát ở máy người nghe.

Ban từ chối join và lệnh ứng dụng theo UID, disconnect socket và gọi `RemoveParticipant`; provider lỗi thì retry ngắt voice. **Giới hạn provider cần kiểm tra:** LiveKit self-host không vô hiệu token đã cấp khi remove/update participant; Cloud có cơ chế thu hồi riêng và cutoff mặc định có buffer thời gian. SDK hiện có chỉ hỗ trợ `removeParticipant(room, identity)`. Vì vậy việc chống phát lại token provider đã cache, đặc biệt token được refresh khi còn quyền mic, chưa được nghiệm thu; không coi kiểm tra Socket.IO giả lập là bằng chứng cho quyền provider sau reconnect. Xem [LiveKit token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/) và [Remove participant](https://docs.livekit.io/intro/basics/rooms-participants-tracks/participants/).

## Kiểm tra khi có lệnh test

Backend: `socket-server/test/karaoke.test.js` và `karaoke-socket.test.js` có các trường hợp quyền chủ lượt, hàng chờ nguyên tử, yêu cầu song ca, không cấp mic thứ ba, lỗi thu hồi, chặn mic/ban, disconnect và chống lệnh lặp. Frontend/server Next: các test `tests/karaoke-*.test.ts*`, gồm thư viện, phân trang, xung đột và nội dung OOXML.

Khi được yêu cầu, chạy bộ test liên quan, rules emulator, TypeScript và build; kiểm tra desktop/mobile và render một Word nhiều trang có dấu tiếng Việt, tên dài, ký tự XML. Nghe thật với hai người hát và một người nghe, dùng tai nghe trên các mạng khác nhau. Thử từ chối mic, đổi người, mất mạng, nhiều tab, grant/revoke lỗi và phát lại token cũ. Chỉ nghiệm thu sau khi đã kiểm tra cả quyền provider lẫn âm thanh thật.

**Trước khi chạy local:** thay đổi schema phòng yêu cầu restart socket, kết thúc mọi phòng hiện có. Phải thông báo người dùng trước khi restart. Không dùng schema mới trên các phòng đang chạy bằng phiên bản cũ. Không triển khai production trong đợt này.

## Kết quả kiểm tra đợt PR

Checkout riêng từ main: 137 test frontend/API (32 file), 49 test backend, 5 test Firebase emulator đều qua. TypeScript no-emit qua. Kiểm tra Chromium desktop/laptop/mobile qua, gồm nút điều khiển trong viewport ở desktop/laptop, hàng chờ dài, thao tác mic, im lặng và mất kết nối. Test dùng audio tổng hợp; chưa xác minh chất lượng song ca thật, phát lại token provider hay mở Word bằng ứng dụng Office. Không deploy production.
