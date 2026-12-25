# Thiết lập Payment Closed Pilot — SePay + TPBank và VNPAY Sandbox

Cập nhật: 11/08/2026. Tài liệu này là checklist thao tác tay cho implementation hiện tại. Không chép secret, private key, số thẻ hoặc mật khẩu ngân hàng vào Git, ảnh chụp màn hình, ticket hay log.

## 1. Phạm vi đã triển khai

- SePay Payment Gateway: `BANK_TRANSFER`/VietQR qua checkout chính thức, sandbox hoặc production.
- VNPAY: hosted checkout và IPN sandbox; production bị khóa cho tới khi có hồ sơ merchant được duyệt.
- Giá gói và discount được server chốt thành snapshot bất biến; client không gửi số tiền.
- Đơn hết hạn sau 15 phút. Chỉ IPN hợp lệ, đúng provider/invoice/VND/số tiền/trạng thái mới kích hoạt gói.
- Return URL chỉ mở trang kết quả và polling; không có quyền đánh dấu đã thanh toán.
- Một giao dịch provider chỉ được claim một lần. Callback lặp không cộng thời hạn lần hai.
- Gói trả trước một lần, không tự động gia hạn. Mua cùng gói cộng thời gian; Plus → Ultra áp dụng ngay và giữ thời gian còn lại; Ultra → Plus bị chặn khi còn hạn.
- Biên nhận được đưa vào outbox sau khi fulfillment commit, rồi gửi qua Resend tới Gmail/email đã xác minh.
- Admin có `/admin/orders`; doanh thu chỉ tính đơn production đã paid/fulfilled, không tính sandbox hoặc đơn 0đ. Không có nút “Mark paid”.

Các endpoint cần cấu hình với nhà cung cấp:

| Provider | Endpoint |
|---|---|
| SePay IPN | `POST https://TEN-MIEN/api/payments/sepay/ipn` |
| VNPAY IPN | `GET https://TEN-MIEN/api/payments/vnpay/ipn` |
| Trang kết quả | `https://TEN-MIEN/payment/result` |
| Receipt job | `GET https://TEN-MIEN/api/cron/payment-receipts` với `Authorization: Bearer CRON_SECRET` |

## 2. Việc bắt buộc trước khi nhập payment secret

1. Rotate Firebase Admin private key và LiveKit secret đang có trong `.env` local; cập nhật bản mới ở Vercel/Render rồi revoke bản cũ. Không cần gửi giá trị cho developer.
2. Nếu từng dùng secret VNPAY trong repo `SE1872_KoiVeterinaryService`, coi secret đó đã lộ và yêu cầu VNPAY cấp/rotate lại. Không tái sử dụng.
3. Tạo email hỗ trợ thật và công bố chính sách bán hàng, hoàn tiền, thời hạn gói, đơn vị cung cấp dịch vụ trên website.
4. Chỉ pilot với danh sách UID cụ thể. Không mở bán công khai bằng cách khai sai loại hình kinh doanh hoặc hồ sơ merchant.

## 3. Đăng ký SePay và nối TPBank cá nhân

SePay là lựa chọn production dễ nhất trong nhóm đã khảo sát vì VietQR hỗ trợ tài khoản cá nhân/doanh nghiệp, tiền vào thẳng tài khoản liên kết và có IPN. TPBank ở đây là tài khoản nhận tiền phía sau SePay, không tích hợp Open API TPBank trực tiếp.

1. Đăng ký tại [my.sepay.vn](https://my.sepay.vn/register), bật Payment Gateway và bắt đầu bằng Sandbox.
2. Trong Payment Gateway → Integration, lấy `MERCHANT ID` và `SECRET KEY` sandbox.
3. Trong Payment Gateway → Configuration → IPN:
   - URL: `https://TEN-MIEN/api/payments/sepay/ipn`.
   - Auth type: `SECRET_KEY`.
   - Tạo secret riêng và đặt cùng giá trị vào `SEPAY_IPN_SECRET`.
   - URL phải HTTPS công khai và trả HTTP 200.
4. Test checkout `BANK_TRANSFER` trong Sandbox. Không dùng Return URL để xác nhận tiền.
5. Để pilot thật, liên kết tài khoản TPBank cá nhân theo [hướng dẫn TPBank của SePay](https://docs.sepay.vn/ket-noi-tpbank.html). Kiểm tra tên chủ tài khoản và quyền chia sẻ biến động đúng trên chính dashboard SePay.
6. Chỉ khi SePay hiển thị tài khoản/payment method đã được duyệt: lấy bộ credential production mới, đặt `SEPAY_ENV=production`, thêm UID pilot vào `PAYMENT_PILOT_UIDS`, sau cùng mới đặt `PAYMENT_LIVE_ENABLED=true`.
7. Nếu SePay không duyệt tài khoản cá nhân cho trường hợp sử dụng này, giữ sandbox; không dựng webhook giả hoặc duyệt tiền bằng ảnh chuyển khoản.

Tài liệu kỹ thuật dùng để triển khai: [API Overview](https://developer.sepay.vn/en/cong-thanh-toan/API/tong-quan), [Payment flow](https://developer.sepay.vn/en/cong-thanh-toan/luong-thanh-toan), [Node.js SDK](https://developer.sepay.vn/en/cong-thanh-toan/sdk/nodejs), [IPN](https://developer.sepay.vn/en/cong-thanh-toan/IPN).

## 4. Đăng ký VNPAY Sandbox

1. Đăng ký sandbox tại [VNPAY developer registration](http://sandbox.vnpayment.vn/devreg/) để nhận `vnp_TmnCode` và `vnp_HashSecret`.
2. Đặt `VNPAY_ENV=sandbox`, `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, giữ `VNPAY_LIVE_ENABLED=false`.
3. Khai báo IPN `https://TEN-MIEN/api/payments/vnpay/ipn` nếu màn sandbox yêu cầu.
4. Test đủ success/fail/cancel, sai checksum, sai amount, callback lặp và giả Return URL.
5. Production chỉ mở sau hợp đồng/SIT và bộ credential mới do VNPAY cấp. Với trạng thái chưa có hộ kinh doanh/doanh nghiệp, implementation phải tiếp tục ở sandbox.

Implementation dùng VND nguyên ở nội bộ và chỉ nhân 100 tại `vnp_Amount`; ký HMAC-SHA512 trên tham số đã sắp xếp; bắt buộc `vnp_ExpireDate`. Xem [VNPAY Pay](https://sandbox.vnpayment.vn/apis/docs/thanh-toan-pay/pay.html) và [Query/Refund](https://sandbox.vnpayment.vn/apis/docs/truy-van-hoan-tien/querydr%26refund.html).

## 5. Biến môi trường

Copy tên biến từ [`.env.example`](../.env.example), điền trong Vercel Project Settings → Environment Variables và local `.env`. Các biến `SEPAY_*`, `VNPAY_*`, `RESEND_API_KEY`, `CRON_SECRET` tuyệt đối không có tiền tố `NEXT_PUBLIC_`.

Sau khi thay secret:

1. Redeploy production/preview tương ứng.
2. Kiểm tra log chỉ có mã lỗi; không có secret, Authorization header, raw private key hay toàn bộ callback chứa dữ liệu thẻ.
3. Xóa deployment cũ nếu nó còn giữ secret đã rotate và revoke secret cũ tại nhà cung cấp.

## 6. Gửi biên nhận tới Gmail bằng Resend

1. Tạo tài khoản Resend, thêm domain gửi email và cấu hình DNS SPF/DKIM theo dashboard Resend.
2. Tạo API key chỉ dùng cho transactional email; đặt `RESEND_API_KEY`.
3. Đặt `PAYMENT_RECEIPT_FROM`, ví dụ `CineMind Billing <billing@domain-cua-ban.vn>` và `PAYMENT_SUPPORT_EMAIL`.
4. Cấu hình Vercel Cron hoặc dịch vụ cron gọi `/api/cron/payment-receipts` mỗi 1–5 phút kèm Bearer `CRON_SECRET`.
5. Gửi thử tới Gmail, kiểm tra Inbox/Spam và nội dung: invoice, gói, giá gốc, giảm giá, số đã trả, provider transaction, thời gian, “không tự động gia hạn”, email hỗ trợ.
6. Nếu email lỗi, payment vẫn giữ `paid`; admin vào `/admin/orders` và dùng “Gửi lại” (bắt buộc MFA + lý do).

## 7. Checklist UAT không được bỏ qua

- [ ] User chưa xác minh email bị chặn.
- [ ] UID ngoài allowlist không tạo được SePay production order.
- [ ] Server lấy đúng giá phiên bản hiện hành; sửa amount trong DevTools không có tác dụng.
- [ ] Discount một phần được reserve; cancel/expire trả lượt; paid chỉ consume một lần.
- [ ] Hai click đồng thời chỉ có một pending order; cùng idempotency key trả cùng order.
- [ ] SePay/VNPAY success đúng amount kích hoạt đúng gói và đúng thời hạn một lần.
- [ ] Sai checksum/secret, invoice, currency, amount hoặc merchant không kích hoạt gói.
- [ ] Callback lặp không cộng thêm tháng/năm và không gửi hai receipt.
- [ ] Redirect giả `?returnStatus=success` không kích hoạt gói.
- [ ] Payment tới sau hết hạn chuyển `requires_review`, không tự cấp gói.
- [ ] Dashboard production revenue loại toàn bộ sandbox và 0đ.
- [ ] Receipt lỗi không rollback entitlement; retry gửi đúng một email nhờ idempotency key.
- [ ] Đối soát số liệu nội bộ với dashboard SePay/VNPAY và sao kê TPBank.

## 8. Quy trình pilot thật và hoàn tiền

1. Dùng 2–5 UID nội bộ; giao dịch thật số tiền nhỏ nhưng đúng giá gói test đã công bố.
2. Lưu bằng chứng đối soát: invoice nội bộ, provider transaction ID, gross, thời gian, trạng thái settlement. Không lưu thông tin đăng nhập ngân hàng.
3. Sai/trùng giao dịch chuyển vào hàng `requires_review`; không yêu cầu khách trả lần hai trước khi kiểm tra.
4. V1 hoàn tiền thủ công trên portal/provider hoặc chuyển khoản có kiểm soát. Admin ghi reason, số tiền, provider reference và bằng chứng; không dùng “mark paid”. Phần workflow refund đầy đủ vẫn là hạng mục tiếp theo.
5. Chỉ mở bán công khai sau khi chốt bằng văn bản: tư cách merchant, MDR/VAT, T+N, cut-off/ngày lễ, refund/chargeback fee, reserve/hold, báo cáo đối soát và SLA.

## 9. Rollback khẩn cấp

1. Đặt `PAYMENT_LIVE_ENABLED=false` để chặn đơn SePay thật mới; giữ endpoint IPN hoạt động để nhận callback của đơn cũ.
2. Đặt `VNPAY_LIVE_ENABLED=false`; không xóa order/event/transaction đã ghi.
3. Export danh sách `pending` và `requires_review`, đối chiếu từng invoice với provider/bank.
4. Rotate credential ngay nếu nghi lộ; không sửa lịch sử ledger để “làm đẹp” dashboard.
