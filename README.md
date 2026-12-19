# AIMSlog

ระบบจัดการครุภัณฑ์สำหรับสาขาวิชาวิทยาการคอมพิวเตอร์ (Asset Information Management System for the Computer Science Department)

โครงงานพิเศษ 2 (คพ.403) ภาคเรียนที่ 1/2569 รหัสโครงงาน `68-2_45_pkp-r2`

- ผู้จัดทำ: นายนิติกร คณะแพง, นายภูเบศ ศรีอนุศิษฏ์
- อาจารย์ที่ปรึกษา: อ.ดร.ภัคพร เสาร์ฝั้น
- ระบบที่ deploy แล้ว: <https://aimslog.vercel.app>

ระบบเว็บสำหรับเจ้าหน้าที่พัสดุ ใช้เก็บทะเบียนครุภัณฑ์ นำเข้าข้อมูลจากไฟล์ Excel ตรวจนับประจำปีด้วย QR Code และออกรายงานเป็น Excel หรือ PDF

Frontend ใช้ React + Vite + Tailwind CSS, Backend ใช้ Node.js + Express, ฐานข้อมูลเป็น MongoDB

## Directory tree

```text
2569-1-cs403-final-submission-68-2_45_pkp-r2/
├── README.md
├── CLAUDE.md                  requirement และข้อตกลงทางเทคนิคของโครงงาน
├── demo/
│   └── 69-1_CS403_68-2_45_pkp-r2_demo_link.txt
├── final_reports/
│   ├── 69-1_CS403_68-2_45_pkp-r2.pdf
│   ├── 69-1_CS403_68-2_45_pkp-r2_abstract_th.txt
│   └── 69-1_CS403_68-2_45_pkp-r2_abstract_en.txt
├── docs/
│   ├── API.md                 รายการ API ทั้งหมด
│   └── aimslog.postman_collection.json
├── backend/
│   ├── .env.example
│   ├── samples/               ไฟล์ Excel ตัวอย่างสำหรับลองนำเข้า
│   ├── src/
│   │   ├── app.js             จุดเริ่มต้นของเซิร์ฟเวอร์
│   │   ├── seed.js            สร้างผู้ใช้เริ่มต้นและตารางงบประมาณ
│   │   ├── controllers/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── services/          logic หลัก (import, ตรวจนับ, งบประมาณ ฯลฯ)
│   │   ├── middleware/        JWT, CSRF, สิทธิ์, อัปโหลดไฟล์
│   │   └── scripts/           reset-password, clean-inspections
│   └── test/
└── aimslog-frontend/
    └── frontend/
        ├── vite.config.js     proxy /api ไป backend ตอนพัฒนา
        ├── vercel.json        ส่งต่อ /api ไป backend บน Render
        └── src/
            ├── pages/
            ├── components/
            ├── services/      เรียก API
            └── utils/
```

## ติดตั้ง

ต้องมี Node.js 20 ขึ้นไป และ MongoDB อย่างใดอย่างหนึ่ง

- [MongoDB Atlas](https://www.mongodb.com/atlas) (แบบฟรีใช้ได้) สร้าง cluster และ database user แล้วเพิ่ม IP ของเครื่องใน Network Access จากนั้นเอา connection string (`mongodb+srv://...`) ไปใช้
- หรือ MongoDB ในเครื่อง ใช้ `mongodb://localhost:27017/aimslog`

### Backend

```bash
git clone https://github.com/ComSciThammasatU-CSAR/2569-1-cs403-final-submission-68-2_45_pkp-r2.git
cd 2569-1-cs403-final-submission-68-2_45_pkp-r2/backend
npm install
cp .env.example .env        # Windows (cmd): copy .env.example .env
```

แก้ไฟล์ `.env`

| ตัวแปร | จำเป็น | ความหมาย |
|---|---|---|
| `MONGO_URI` | ใช่ | connection string ของ MongoDB |
| `JWT_SECRET` | ใช่ | ข้อความสุ่มสำหรับเซ็น JWT ถ้าไม่ตั้ง เซิร์ฟเวอร์จะไม่เริ่มทำงาน |
| `PORT` | ไม่ | พอร์ตของ API (ค่าเริ่มต้น `4000`) |
| `FRONTEND_ORIGIN` | ไม่ | โดเมนของ frontend ใช้เมื่อเรียก API ข้ามโดเมน (ค่าเริ่มต้น `http://localhost:5173`) |
| `NODE_ENV` | ไม่ | ตั้งเป็น `production` บนเซิร์ฟเวอร์จริง |
| `DNS_SERVERS` | ไม่ | ถ้าเจอ `querySrv ECONNREFUSED` ให้ตั้งเป็น `8.8.8.8,1.1.1.1` |
| `SEED_ADMIN_PASSWORD`, `SEED_USER_PASSWORD` | ไม่ | รหัสผ่านเริ่มต้นของ `npm run seed` (ถ้าไม่ตั้งใช้ `123456`) |

สุ่ม `JWT_SECRET` ได้ด้วย

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

สร้างผู้ใช้เริ่มต้นและตารางงบประมาณ (รันซ้ำได้ ไม่สร้างซ้ำ)

```bash
npm run seed
```

### Frontend

```bash
cd ../aimslog-frontend/frontend
npm install
```

## รันระบบ

เปิด terminal 2 หน้าต่าง

```bash
# หน้าต่างที่ 1
cd backend
npm run dev
```

```bash
# หน้าต่างที่ 2
cd aimslog-frontend/frontend
npm run dev
```

เปิด <http://localhost:5173> ส่วน API อยู่ที่พอร์ต 4000 เช็กได้ที่ <http://localhost:4000/api/health> (ควรได้ `"database": "connected"`)

ถ้า backend ไม่ได้รันที่พอร์ต 4000 ให้ตั้ง `VITE_PROXY_TARGET` ตอนรัน frontend เช่น `VITE_PROXY_TARGET=http://localhost:5000 npm run dev`

## วิธีใช้งาน

### เข้าสู่ระบบ

`npm run seed` สร้างบัญชี 2 บัญชี รหัสผ่านเริ่มต้นคือ `123456` (หรือค่าที่ตั้งใน `.env`) และระบบบังคับให้เปลี่ยนรหัสผ่านตอนเข้าครั้งแรก

| Username | สิทธิ์ |
|---|---|
| `admin` | ผู้ดูแลระบบ ทำได้ทุกอย่าง |
| `staff` | ผู้ใช้ปกติ (ดูอย่างเดียว) ปรับเป็นเจ้าหน้าที่ได้ที่เมนู "จัดการผู้ใช้" |

ถ้ากรอกรหัสผิดติดกัน 5 ครั้ง บัญชีจะถูกล็อก 15 นาที เปิดการยืนยันตัวตน 2 ขั้น (MFA) ได้ที่หน้าโปรไฟล์

### สิทธิ์ของแต่ละบทบาท

| ทำอะไรได้ | admin | staff | user |
|---|:-:|:-:|:-:|
| ดู ค้นหาครุภัณฑ์ ดูรายงาน | ได้ | ได้ | ได้ |
| เพิ่ม/แก้ไขครุภัณฑ์ นำเข้า Excel พิมพ์ QR ปิดรอบตรวจนับ | ได้ | ได้ | - |
| บันทึกผลตรวจนับ | ได้ | เฉพาะที่เป็นกรรมการของรอบนั้น | - |
| ลบครุภัณฑ์ เปิดรอบตรวจนับและแต่งตั้งกรรมการ จัดการผู้ใช้ ดูบันทึกกิจกรรม | ได้ | - | - |

### ขั้นตอนหลัก

1. **นำเข้าข้อมูล** เมนู "นำเข้า Excel" เลือกไฟล์ `.xlsx` ตรวจการจับคู่คอลัมน์ ดูผลเทียบกับข้อมูลในระบบ แล้วกดนำเข้า ลองใช้ไฟล์ใน `backend/samples/` ได้
2. **ค้นหาและแก้ไข** เมนู "ครุภัณฑ์" ค้นหาด้วยเลขครุภัณฑ์ ชื่อ สถานที่ หรือผู้ถือครอง กดรายการเพื่อดูรายละเอียด ประวัติการแก้ไข และ QR Code
3. **พิมพ์ QR** เลือกครุภัณฑ์ที่ต้องการ แล้วพิมพ์สติกเกอร์ไปติด
4. **เปิดรอบตรวจนับ** (admin) เมนู "ตรวจนับ" เลือกปีงบประมาณและกรรมการ
5. **ตรวจนับ** (กรรมการ) สแกน QR หรือค้นหาครุภัณฑ์ เลือกผลตรวจแล้วบันทึก ผล "จำหน่ายแล้ว" และ "หาไม่พบ" ต้องใส่หมายเหตุ แก้ผลได้จนกว่าจะปิดรอบ
6. **ปิดรอบ** ผลที่ตรวจจะถูกล็อก
7. **ออกรายงาน** เมนู "รายงาน" เลือกตัวกรอง แล้วกด "ส่งออก Excel" หรือ "พิมพ์ / PDF" (เลือกบันทึกเป็น PDF ในหน้าต่างพิมพ์ของเบราว์เซอร์)

วิธีใช้แต่ละหน้าอธิบายไว้ในเมนู "คู่มือการใช้งาน" ภายในระบบด้วย

เลขครุภัณฑ์ซ้ำกันได้ ระบบใช้ `_id` ระบุแต่ละชิ้น (และใส่ไว้ใน QR Code)

## ทดสอบ

```bash
cd backend
npm test
```

ส่วน integration test ใช้ MongoDB ชั่วคราว (`mongodb-memory-server`) ครั้งแรกจะดาวน์โหลดตัว MongoDB ถ้าดาวน์โหลดไม่ได้ ส่วนนี้จะถูกข้าม

ทดสอบ API ด้วย Postman ได้โดยนำเข้า `docs/aimslog.postman_collection.json`

## Deploy

| ส่วน | บริการ | ตั้งค่า |
|---|---|---|
| Frontend | Vercel | Root Directory = `aimslog-frontend/frontend` |
| Backend | Render | Root Directory = `backend`, Build = `npm install`, Start = `npm start` |
| ฐานข้อมูล | MongoDB Atlas | |

ตั้ง environment variables บน Render: `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`, `FRONTEND_ORIGIN` ถ้าเปลี่ยนที่อยู่ backend ให้แก้ปลายทางใน `aimslog-frontend/frontend/vercel.json` ด้วย

Render แบบฟรีจะหยุดเซิร์ฟเวอร์เมื่อไม่มีคนใช้ การเปิดเว็บครั้งแรกอาจรอ 30-60 วินาที

## คำสั่งสำหรับผู้ดูแลระบบ

รันในโฟลเดอร์ `backend/`

```bash
npm run reset-password -- <username>      # สุ่มรหัสชั่วคราวให้ และบังคับเปลี่ยนตอน login
npm run clean-inspections                 # แสดงรายการรอบตรวจนับ
npm run clean-inspections -- <id>         # ล้างรอบตรวจนับทดสอบ 1 รอบ
npm run clean-inspections -- --all        # ล้างทุกรอบ
```

ข้อมูลสำรอง: admin ดาวน์โหลดไฟล์สำรองทั้งระบบเป็น Excel ได้ที่เมนู "ถังขยะ / สำรองข้อมูล" MongoDB Atlas แบบฟรีไม่สำรองให้อัตโนมัติ ควรดาวน์โหลดก่อนนำเข้าข้อมูลทุกครั้ง
