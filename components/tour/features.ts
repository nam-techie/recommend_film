import shots from './shots.json'

export type ShotName = keyof typeof shots
export interface TourStep { shot: ShotName; title: string; text: string; note: string }
export interface Feature {
  id: string; name: string; headline: string; text: string
  /** Where the real thing lives. */
  href: string; action: string
  /** Who can use it, in one line. */
  plan: string
  steps: TourStep[]
}

export const coverOf = (feature: Feature) => `/tour/cover-${feature.id}.webp`

export const FEATURES: Feature[] = [
  {
    id: 'rap-3d', name: 'Rạp phim 3D', headline: 'Cả rạp phim, ngay trong trình duyệt', text: 'Chọn ghế, nhìn quanh rạp và xem phim cùng bạn bè như đang ngồi cạnh nhau.',
    href: '/watch-party/demo-3d', action: 'Vào thử rạp 3D', plan: 'Ai cũng vào được. Mở phòng riêng cần CinePass Plus hoặc Ultra.',
    steps: [
      { shot: 'pick', title: 'Chọn phim, bấm “Xem chung”', text: 'Nút nằm ngay cạnh “Xem ngay” ở trang phim.', note: 'Bấm vào đây để mở phòng' },
      { shot: 'join', title: 'Gửi link cho bạn bè', text: 'Bạn bè mở link là thấy phòng của bạn. Chưa có tài khoản thì vào bằng một cái tên ẩn danh do CineMind đặt giúp.', note: 'Không cần tài khoản cũng vào được' },
      { shot: 'seat', title: 'Chọn ghế rồi cùng xem', text: 'Mỗi người giữ một ghế. Chủ phòng bấm phát, cả phòng xem cùng một đoạn phim.', note: 'Chạm vào ghế trống để chọn' },
    ],
  },
  {
    id: 'karaoke', name: 'Karaoke', headline: 'Hát karaoke với bạn bè ở xa', text: 'Chọn bài trên YouTube, bật mic rồi thay nhau hát trong cùng một phòng.',
    href: '/karaoke', action: 'Mở Karaoke', plan: 'Đăng nhập là vào nghe và cổ vũ được. Plus hát solo, Ultra mở phòng và song ca.',
    steps: [
      { shot: 'kara-pick', title: 'Tìm bài muốn hát', text: 'Gõ tên bài, tên ca sĩ hoặc dán link YouTube. Bài được xếp vào hàng chờ của cả phòng.', note: 'Gõ tên bài hoặc ca sĩ' },
      { shot: 'kara-sing', title: 'Bật mic và hát', text: 'Nhạc chạy cùng lúc cho cả phòng. Nên đeo tai nghe để giọng không bị vọng.', note: 'Tới lượt thì bật mic' },
      { shot: 'kara-duet', title: 'Rủ người khác hát cùng', text: 'Bạn bè xin hát chung, bạn đồng ý là thành song ca. Ai không hát thì thả tim, vỗ tay.', note: 'Đồng ý là hát chung luôn' },
    ],
  },
  {
    id: 'doi-mau', name: 'Đổi màu cả trang', headline: 'Đổi màu cả trang theo ý bạn', text: 'Bấm thử một màu bên dưới, trang này đổi theo ngay.',
    href: '/pricing', action: 'Xem gói có đổi màu', plan: 'Plus có 3 bộ màu, Ultra có đủ 6.',
    steps: [
      { shot: 'colour-open', title: 'Mở bảng giao diện', text: 'Nút bảng màu luôn nằm ở góc trên của trang.', note: 'Bảng màu ở đây' },
      { shot: 'colour-pick', title: 'Chọn một bộ màu', text: 'Trong bảng này còn có kiểu chữ tiêu đề và các hiệu ứng chuyển động.', note: 'Chọn là đổi liền' },
      { shot: 'colour-done', title: 'Cả trang đổi theo', text: 'Lựa chọn được nhớ trên máy, lần sau vào vẫn là màu đó.', note: 'Nút bấm cũng đổi màu theo' },
    ],
  },
  {
    id: 'the-thanh-vien', name: 'Thẻ thành viên', headline: 'Tấm thẻ treo dây mang tên bạn', text: 'Gõ tên bạn vào, rồi nắm tấm thẻ kéo thử. Bấm vào thẻ để lật mặt sau.',
    href: '/pricing', action: 'Xem gói có thẻ', plan: 'Thẻ treo dây có từ CinePass Plus. Thẻ chia sẻ thì tài khoản nào cũng tạo được.',
    steps: [
      { shot: 'card-share', title: 'Tạo thẻ để khoe', text: 'Ngoài thẻ treo dây, bạn tạo được ảnh thẻ với phim và thống kê của mình để gửi bạn bè hoặc đăng story.', note: 'Lưu ảnh rồi gửi bạn bè' },
    ],
  },
  {
    id: 'tam-trang', name: 'Tìm phim theo tâm trạng', headline: 'Chưa biết xem gì? Cứ tả ra', text: 'Bấm một tâm trạng, hoặc viết một câu như đang nói với bạn bè.',
    href: '/ai-recommender', action: 'Tìm phim thử', plan: 'Ai cũng bấm tâm trạng được. Tả bằng câu cần đăng nhập.',
    steps: [
      { shot: 'mood-tap', title: 'Bấm một tâm trạng', text: 'Muốn cười, muốn khóc hay muốn sợ, mỗi nút dẫn tới một kho phim hợp với lúc đó.', note: 'Đang mệt thì bấm cái này' },
      { shot: 'mood-write', title: 'Hoặc tả bằng một câu', text: 'Thể loại, độ dài, điều không thích: viết tự nhiên là được.', note: 'Viết như đang nhắn tin' },
      { shot: 'mood-found', title: 'Nhận phim kèm lý do', text: 'Mỗi phim đều ghi vì sao được chọn, để bạn quyết cho nhanh.', note: 'Có lý do cho từng phim' },
    ],
  },
  {
    id: 'nhom-phim', name: 'Nhóm phim', headline: 'Tối nay xem gì? Để cả nhóm bầu', text: 'Cùng đề xuất, cùng bỏ phiếu, hết cảnh mỗi người một ý.',
    href: '/movie-nights', action: 'Mở Nhóm phim', plan: 'Được mời thì tham gia miễn phí. Lập nhóm cần Plus hoặc Ultra.',
    steps: [
      { shot: 'night-make', title: 'Lập nhóm', text: 'Đặt tên rồi mời bạn bè. Ai cũng đề xuất được phim mình thích.', note: 'Đặt tên cho buổi xem' },
      { shot: 'night-vote', title: 'Cả nhóm bỏ phiếu', text: 'Mỗi người chọn “Muốn xem” hoặc “Bỏ qua” cho từng phim.', note: 'Bỏ phiếu ở đây' },
      { shot: 'night-done', title: 'Chốt phim', text: 'Phim được chốt rồi thì hẹn giờ, hoặc mở phòng xem chung luôn.', note: 'Phim cả nhóm đã chọn' },
    ],
  },
  {
    id: 'dieu-khien', name: 'Điện thoại điều khiển', headline: 'Điện thoại thành cái điều khiển', text: 'Mở phim trên máy tính hoặc TV, ngồi xa vẫn dừng, tua và đổi tập được.',
    href: '/remote', action: 'Ghép điện thoại', plan: 'Cần CinePass Plus hoặc Ultra, hai máy cùng một tài khoản.',
    steps: [
      { shot: 'remote-pair', title: 'Nhập mã ghép', text: 'Màn hình đang chiếu phim cho bạn một mã. Gõ mã đó vào điện thoại.', note: 'Ghép một lần là xong' },
      { shot: 'remote-on', title: 'Điều khiển từ xa', text: 'Phát, dừng, tua 10 giây, chuyển tập. Ultra chỉnh được cả âm lượng.', note: 'Bấm ở đây, màn hình dừng theo' },
    ],
  },
  {
    id: 'gu-phim', name: 'Gu phim của bạn', headline: 'Xem nhiều rồi, gu của bạn là gì?', text: 'CineMind gom những gì bạn đã xem thành vài biểu đồ dễ hiểu, chỉ mình bạn thấy.',
    href: '/account', action: 'Xem gu của tôi', plan: 'Tài khoản nào cũng có thống kê. Plus và Ultra có thêm từng tuần, giờ hay xem và mức xem hết tập.',
    steps: [
      { shot: 'stats-days', title: 'Lịch xem phim', text: 'Mỗi ô là một ngày, càng đậm là hôm đó xem càng lâu.', note: 'Ngày nào cày phim là lộ hết' },
      { shot: 'stats-genre', title: 'Thể loại và giờ hay xem', text: 'Biết mình mê thể loại nào, hay xem lúc nào trong ngày.', note: 'Gu của bạn nằm ở đây' },
    ],
  },
]
