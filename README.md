# SAMIC — Shrimp Aquaculture Management IC (2D & 3D Digital Twin)

Ứng dụng web mô tả và mô phỏng trực quan **2D & 3D** cho vi mạch số **SAMIC** thuộc cuộc thi **Mekong IC Design Challenge 2027** (Synopsys SARA × Trường Bách khoa, Đại học Cần Thơ).

- **Live Demo (Cloudflare Pages):** https://samic-ic.pages.dev

## Tính năng chính

- **Mô phỏng 3D Ao tôm thẻ chân trắng (Three.js):** Mặt nước lợ gợn sóng động, 2 giàn quạt cánh guồng 1–2 HP (Quạt 1 chính & Quạt 2 tăng cường/dự phòng), hạt nước bắn 3D, phao cảm biến I2C kèm chổi gạt rửa rong rêu, tủ điện SAMIC với tháp đèn Xanh/Vàng/Đỏ + vòng sóng âm thanh còi báo động và đàn tôm 3D phản ứng theo stress.
- **Mô phỏng 3D Vi mạch QFP-48 & Die Silicon:** Mở/đóng nắp Epoxy quan sát dây nối vàng (bond wires) và 8 khối silicon nội chip phát sáng theo dòng dữ liệu thời gian thực; hỗ trợ chế độ chia đôi 3D Ao tôm + 3D Die.
- **Phòng Lab 2D Thời gian thực:**
  - Sơ đồ nguyên lý động 2D (*Hình 1*) có xung tín hiệu trên bus I2C (`SDA/SCL`), nhánh `ADC 12-bit`, phát hiện mức logic điện thế, khối an toàn tối cao và FSM.
  - Bản đồ thủy động lực & hành vi đàn tôm 2D (60 FPS).
  - Dao động ký số 4 kênh & giải mã khung bus I2C (`START`, `ADDR 0x48`, `ACK/NACK`, `DATA Q8.8`).
- **Động cơ Logic chuẩn xác theo đặc tả `Final/SAMIC.docx` & `Mentor/IC_Detail.pdf`:**
  - Đầy đủ 7 trạng thái môi trường (`S0–S6`), 6 mã sự cố vòng kín (`F1–F5`, `E1`), công tắc gạt tay mã Gray (`Auto / Force-ON / Force-OFF`), chế độ mở rộng v3 (`DO` & độ mặn kèm `EC LUT 17 mức`) và bộ giải mã bit `Signed Q8.8`.

## Chạy cục bộ

```bash
npm install
npm run dev
```

## Build & Deploy lên Cloudflare Pages

```bash
npm run build
npx wrangler pages deploy dist --project-name samic-ic --branch main
```
