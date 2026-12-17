# Ví Đại Đế V5.1 Cloud
Bản chuyển đổi V5.0 SQLite sang Google Sheets + Apps Script. GitHub chỉ lưu mã nguồn (repository Public theo lựa chọn của chủ dự án; chỉ chứa mã nguồn), website chạy trên Google Apps Script, không phải GitHub Pages. Mở chính web app trên PC/iOS/Android bằng tài khoản Google chủ sở hữu.

## Triển khai (không cần thuê server)
1. Đăng nhập đúng tài khoản Google tại https://script.google.com/ và tạo New project, tên **Ví Đại Đế Cloud**.
2. Project Settings → bật **Show "appsscript.json" manifest file in editor**.
3. Trong Editor, thay **Code.gs** bằng toàn bộ `gas/Code.gs`. Thêm file HTML tên **Index** và dán `gas/Index.html`. Thay manifest **appsscript.json** bằng `gas/appsscript.json`. Save. Advanced services Sheets v4 và Drive v3 được khai báo trong manifest; nếu dùng Google Cloud project riêng, bật Google Sheets API và Google Drive API trong Cloud Console của project đó.
4. Chọn function **setupCloud**, Run, cấp quyền theo Google. Chỉ thực hiện với tài khoản của chính bạn. Hàm tạo Sheet riêng tên **Ví Đại Đế Database** (không ghi đè dữ liệu nếu chạy lần hai). Không chia sẻ file database.
5. Deploy → **New deployment → Web app** → Execute as **Me**, Who has access **Only myself** (chỉ mình tôi). Deploy và mở URL `/exec`. Nếu có báo lỗi quyền, xác nhận đang đăng nhập đúng Google chủ dự án. Không đổi thành Anyone để khắc phục.
6. Sau khi chạy được, chọn function **installCloudTriggers** → Run để tự động ghi giao dịch định kỳ và sao lưu Drive mỗi ngày. Tự động hóa phụ thuộc quota/trigger Google; kiểm tra Executions nếu chưa chạy.
7. Trên iPhone mở URL bằng Safari; Android mở bằng Chrome. Có thể tạo lối tắt màn hình chính bằng chức năng trình duyệt nếu hỗ trợ. Không phải native app/widget hệ điều hành. Lưu link web app, không dùng link trình chỉnh sửa làm link ứng dụng.
8. Mỗi lần nâng cấp project: Deploy → Manage deployments → Edit → New version → Deploy (giữ URL đang dùng). Giữ nguyên Script Properties và Sheet.

## Gemini API và Telegram
Project Settings → Script Properties → Add script property:
- `GEMINI_API_KEY`: key riêng lấy ở https://aistudio.google.com/apikey ; `GEMINI_MODEL`: model Gemini được tài khoản API hỗ trợ, lấy chính xác ID trong AI Studio (không có tiền tố models/ cũng được). Không để khóa trong GitHub, Sheet, HTML hoặc ảnh chụp màn hình.
- `TELEGRAM_BOT_TOKEN`: bot riêng tạo qua @BotFather. Chạy lại `installCloudTriggers` để tạo trigger polling khoảng mỗi phút. Không cài webhook cho bot này, nếu bot đang sử dụng webhook nơi khác thì dùng bot riêng mới (không tự xóa webhook của hệ thống khác).
- Không thay các property tự sinh DB_ID, OWNER_EMAIL, ACTIVE_SPACE, BACKUP_FOLDER.
- Trong trang Telegram tạo mã ghép nối, gửi `/ketnoi <mã>` trong chat riêng. Ví dụ “chi 45k ăn sáng tiền mặt”. Kiểm tra thông tin dự thảo và gửi `/confirm <mã>`. Gửi `/ngat` để hủy hoặc hủy trong web. Một chat riêng / một không gian ghép nối mỗi lần; mã hết hạn sau 10 phút. Không gửi số tài khoản/thông tin nhạy cảm cho bot.
- Gemini chỉ nhận nội dung nếu người dùng chọn cloud và xác nhận đồng ý gửi; giới hạn nội bộ 50 lượt/ngày UTC (quota/chi phí thực tế do Gemini quy định). Có bộ phân tích văn bản và báo cáo nội bộ không yêu cầu key; OCR ảnh cần Gemini Vision, không dùng Tesseract local.
- Script Properties chỉ dành cho chủ project, không thêm đồng nghiệp làm editor nếu chưa thiết kế bảo mật riêng.

## Đẩy code lên GitHub
Repository hiện tại: https://github.com/khanhithubt1/vi-dai-de-cloud (Public). Không bao giờ tải dữ liệu cá nhân hoặc credentials lên repository.
Giải nén, mở terminal ở thư mục này. Nếu dùng GitHub CLI (`gh`), đăng nhập GitHub trên máy trước:
```bash
git init -b main
git add .
git commit -m "Ví Đại Đế V5.1 Cloud"
gh auth login
gh repo create vi-dai-de-cloud --public --source . --remote origin --push
```
Hoặc tạo repo trống (Public hoặc Private) trên github.com/new, chạy 4 lệnh Git cơ bản và `git remote add origin https://github.com/TEN-GITHUB/vi-dai-de-cloud.git`, `git push -u origin main`. Nếu repo đã tồn tại, không dùng force push; kiểm tra trước. Không bật GitHub Pages cho ứng dụng tài chính này. Không commit dữ liệu backup, API keys, token, file xác thực clasp, ID deployment chứa quyền nhạy cảm.
Có thể sử dụng clasp để đồng bộ code sau này; bản này triển khai thủ công không cần cài Node hoặc clasp.

## Chuyển dữ liệu V5.0
1. Mở V5.0, chọn từng không gian → Cài đặt → Tải bản sao lưu JSON.
2. Trong Cloud tạo sổ mới hoặc chọn sổ cần chuyển → Cài đặt → Nhập / khôi phục → chọn file JSON → xác nhận.
3. Mỗi lần khôi phục thay dữ liệu toàn bộ sổ đang mở; tự lưu snapshot Drive trước khi thay đổi (nếu không tạo được snapshot, thao tác bị từ chối). Đối chiếu số dư, số giao dịch, ngân sách, tài sản và đối soát. Giữ bản V5.0 và backup gốc tới khi kiểm tra xong. Tài khoản, mật khẩu, lời mời, phiên đăng nhập và kết nối Telegram V5.0 không chuyển.
4. Có thể dùng dữ liệu mẫu bằng cách tạo không gian với checkbox dữ liệu mẫu; sổ mặc định tạo không có số tiền ban đầu. Không ghi dữ liệu thử vào sổ thật.

## Database và bảo mật
Các tab Workspaces, Settings, Wallets, Categories, Transactions, Budgets, Savings, SavingEvents, Debts, DebtEvents, Recurring, RecurringRuns, Assets, StatementLinks. Mỗi bản ghi được phân theo workspace_id, record_json là bản ghi chuẩn; các cột sau để xem. Không chỉnh trực tiếp trong Sheets; sai lệch bị từ chối. Mọi thao tác ghi sổ qua app: LockService + kiểm revision + batchUpdate toàn bộ các tab thay đổi một lần. Dữ liệu được ghi dạng string/number (không chạy công thức từ ghi chú). Bản Cloud cá nhân giới hạn tối đa 10 sổ / 10.000 bản ghi tổng, gói ghi 5 MB; do quota của Apps Script/Sheets, không dùng như database SaaS nhiều khách. Backup JSON riêng trên Drive; không tự xóa backup. Chủ tài khoản Google quản lý quyền; không có mã hóa dữ liệu riêng trong ứng dụng. Bật 2FA Google và kiểm tra quyền chia sẻ.
## Tính năng
Giữ giao diện V5, thu chi/chuyển ví, danh mục, ngân sách, tiết kiệm, công nợ, lịch, báo cáo, tài sản, sao kê CSV, trợ lý Gemini, Telegram, không gian tài chính, backup Drive. Không có chia sẻ đa tài khoản, phân quyền SaaS/thanh toán gói, native app, service worker/offline sync, lưu nháp offline hoặc OCR Tesseract trong Cloud cá nhân. Lịch chạy qua trigger, có thể trễ. Bản này chưa kiểm chứng bằng tài khoản Google thật; hãy test dữ liệu mẫu trước.
## Source & tests
- `src/` — mã V5 và lớp thích nghi Apps Script/Sheets.
- `tools/build.py` — build 3 file sẵn đưa vào Apps Script. Python 3.
- `gas/` — sản phẩm build đã đóng gói, không cần build lại nếu không chỉnh code.
- `tests/cloud-test.cjs` — Node.js 24 mock dịch vụ Google; kiểm tra luồng lưu sổ, khóa và revision, tách sổ, lỗi ghi, tài sản, mục tiêu, công nợ, định kỳ, sao kê, backup, restore, quyền owner và render 15 màn hình qua DOM giả.
```bash
python3 tools/build.py
node --check < gas/Code.gs
node tests/cloud-test.cjs
```
Tests mô phỏng không thay thế kiểm thử OAuth, quota, Drive, Sheets, Gemini, Telegram và Apps Script live.
