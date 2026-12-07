# 🐰 Vương Quốc Thỏ Ngọc (Bunny Arcade)

Bộ mini-game đáng yêu, dí dỏm 1–2 người chơi dành riêng cho hai bạn, xoay quanh bé **Thỏ Ngọc**!  
Chạy trực tiếp trên trình duyệt **iPhone, Android và Windows**, kết nối 2 máy qua **Mã phòng 4 ký tự / Quét QR** (WebRTC P2P — không cần server backend hay database).

## 🎮 Các Mini-Game (Chặng 1)
1. **⚡ Thỏ Phá Phách** *(Đèn Đỏ Đèn Xanh)* — 1P vs AI Bạn Gái, 2P Co-op cùng phá, hoặc 2P 1v1 (1 người làm Thỏ Ngọc, 1 người đóng vai Bạn Gái quay đầu bắt quả tang & giả vờ ho!).
2. **🫧 Thỏ Chạy Trốn Bồn Tắm** — Né bong bóng xà phòng, vòi sen, máy sấy bay từ 4 phía trong 1 màn hình điện thoại; chế độ 2P Co-op có tính năng chạy lại ôm lau khô cứu bồ!
3. **🧩 Pikachu Ảnh Thỏ Ngọc** — Nối 2 ảnh bé Ngọc giống nhau (tối đa 3 đoạn gấp khúc) sử dụng toàn bộ kho ảnh thật của bé Ngọc, hỗ trợ 1P, 2P Co-op và 2P Đua tốc.

## 📸 Thêm ảnh bé Ngọc mới
1. Thả thêm ảnh `.jpg` / `.png` của bé Ngọc vào thư mục `raw-photos/`.
2. Nhấp đúp file **`update-photos.bat`** — script sẽ tự động nén nhẹ, cắt vuông chuẩn hướng EXIF và cập nhật `assets/photos/manifest.json`.
*(Thư mục `raw-photos/` được liệt kê trong `.gitignore` nên chỉ ảnh đã tối ưu gọn nhẹ trong `assets/photos/` mới được đưa lên GitHub Pages.)*

## ▶️ Chạy thử trên máy tính
Nhấp đúp **`play-local.bat`** (hoặc chạy `python -m http.server 8080`) rồi mở `http://localhost:8080`.  
💡 **Mẹo tự test 2 người trên 1 máy:** Tạo phòng ở tab 1 → bấm **Copy link mời** → dán vào tab ẩn danh hoặc điện thoại!

## 🌐 Đưa lên GitHub Pages
1. Tạo một repository mới trên GitHub và đẩy toàn bộ mã nguồn (trừ `raw-photos/`) lên nhánh `main`.
2. Vào **Settings → Pages → Source: Deploy from a branch (`main` / `/ (root)`) → Save**.
3. Sau 1 phút sẽ có link `https://<ten-github>.github.io/<ten-repo>/` để mở chơi trên mọi điện thoại!
