# Admin Users: sở thích chỉ đọc và audit theo người dùng

## Nguyên nhân

- `getAdminUserInsights` gọi `computeUserFeatures`, vốn ghi lại `personalization/userFeatures/{uid}`. Read model này chỉ dùng các phiên đủ điều kiện của recommendation engine và thiếu nguồn sở thích tự chọn/thư viện.
- UI dùng eligibility để thông báo thiếu 3 phim/60 phút, khiến quản trị viên hiểu nhầm dữ liệu chưa tồn tại.
- User Detail đọc toàn bộ audit logs trước khi lọc UID, dù tab Audit chưa được mở.
- Thiếu index playback có fallback đọc toàn bộ collection.

## Kiến trúc sau sửa

- `GET /api/admin/users/{uid}` chỉ đọc Firebase Auth, public profile và entitlement của đúng UID.
- Tab Sở thích tự tải `GET /api/admin/users/{uid}/preferences`, được bảo vệ bởi `analytics.read`, trả về `private, no-store`.
- Aggregation riêng chỉ đọc thể loại tự chọn, thư viện, cài đặt, playback sessions lọc UID, features đã lưu, recommendation events và resume. Không gọi recommendation engine, không ghi Firebase. Không dùng eligibility, thời lượng tối thiểu, số phim tối thiểu hay trạng thái bật/tắt để ẩn dữ liệu.
- Playback đã xác minh, embed ước tính, cache và resume được trình bày riêng. Các phiên chưa qualified/chưa finalized vẫn có thể cung cấp tín hiệu; chúng không được biến thành KPI qualified. KPI hiện tại vẫn đọc aggregates đã xác minh.
- Mỗi nguồn lỗi có thông báo riêng; các nguồn khác vẫn hiển thị. Cài đặt lỗi trả trạng thái chưa xác định thay vì mặc định báo đã bật.
- Tab Audit tự tải `GET /api/admin/users/{uid}/audit`, giữ quyền `requireAdmin`, mặc định 20, tối đa 50 bản ghi/trang và có cursor ràng buộc UID.
- Trang audit đầu dùng `orderByChild('targetUid').equalTo(uid).limitToLast(limit + 1)`. Trang tiếp dùng `startAt(uid).endBefore(uid, key)` trên cùng index để vừa giới hạn đúng UID vừa loại trừ khóa cuối trang trước.
- Thứ tự audit là khóa Firebase giảm dần, không phải sort toàn bộ theo `createdAt`. Khóa push thường theo thứ tự tạo; các ID tùy chỉnh có thể không theo thời gian. UI nêu rõ điều này và hiển thị thời gian thực của từng sự kiện. Không cần thêm index ghép/migration.
- Filter status của endpoint áp dụng trên từng batch giới hạn; có thể trả trang rỗng kèm nextCursor. Client dùng filter phải tiếp tục khi còn cursor.
- Timeline vẫn yêu cầu lý do/MFA/audit; hiển thị tối đa 200 phiên trong 90 ngày, có nhãn chưa chốt. Nút mở timeline độc lập với lỗi tải KPI. Resume timeline giữ giới hạn hiện có.
- `computeUserFeatures` vẫn giữ rule 3 phim/3600 giây cho recommendation phía user. Cả Admin và engine dùng reader sessions có index UID, thiếu index báo `ANALYTICS_UID_INDEX_MISSING` (503), không fallback full scan.

## File thay đổi trong task

Sửa:

- `components/admin/UsersAdminPage.tsx`
- `components/admin/UserAnalyticsActivity.tsx`
- `lib/admin-user-insights.ts`
- `lib/server/admin-user-insights.ts`
- `lib/server/admin-users.ts`
- `lib/server/personalization.ts`

Thêm:

- `components/admin/UserPreferencesPanel.tsx`
- `components/admin/UserAuditPanel.tsx`
- `lib/admin-user-preferences.ts`
- `lib/server/admin-user-preferences.ts`
- `lib/server/admin-user-audit.ts`
- `lib/server/user-playback-sessions.ts`
- `app/api/admin/users/[uid]/preferences/route.ts`
- `app/api/admin/users/[uid]/audit/route.ts`
- `tests/admin-user-preferences.test.ts`
- `tests/admin-user-audit.test.ts`
- `tests/personalization-index.test.ts`
- `tests/admin-user-panels.test.tsx`
- `tests/admin-user-detail.test.ts`
- Tài liệu này.

Các thay đổi đã có trước trong working tree được giữ nguyên; không reset, clean, stage hay commit.

## Kiểm chứng và production

- Đã bổ sung test cho 0/1 tín hiệu, favorite genres, thư viện kiểu cũ/mới, disabled, read không ghi Firebase, nguồn lỗi, phân loại embed, tương tác, audit UID/cursor/status/limit, invalid cursor, lazy-load, basic detail và recommendation eligibility.
- Theo yêu cầu mới nhất: KHÔNG chạy test, full suite, typecheck hoặc build. Không có kết quả pass để khẳng định. Chỉ rà soát source/diff và dùng `git diff --check` kiểm tra whitespace.
- Không sửa Firebase Rules trong task này. Repo đã có index `analytics/playbackSessions.uid` và `monetization/auditLogs.targetUid`. Nếu production chưa có, cần deploy rules hiện hành qua quy trình của dự án. Không thực hiện deploy hay migration.
- Chưa xác minh dữ liệu, index, quyền thực tế và hiệu năng trên production; chưa kiểm tra giao diện trong trình duyệt.
- Preference aggregation đọc tất cả nguồn thuộc UID, không quét toàn bộ người dùng. Với tài khoản có lịch sử rất lớn, cần đo tải thực tế để quyết định materialized read model hoặc pagination theo nguồn trong một task riêng.
- Trang Audit toàn cục và thông báo admin hiện vẫn dùng implementation cũ; task này chỉ thay đường đọc audit trong User Detail.
