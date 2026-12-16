# AIMSlog — ระบบจัดการครุภัณฑ์สำหรับสาขาวิชาวิทยาการคอมพิวเตอร์

*Asset Information Management System for the Computer Science Department*

โครงงานพิเศษ 2 (คพ.403) ภาคการศึกษาที่ 1/2569 · รหัสโครงงาน `68-2_45_pkp-r2`
สาขาวิชาวิทยาการคอมพิวเตอร์ คณะวิทยาศาสตร์และเทคโนโลยี มหาวิทยาลัยธรรมศาสตร์

| | |
|---|---|
| ผู้จัดทำ | นายนิติกร คณะแพง และ นายภูเบศ ศรีอนุศิษฏ์ |
| อาจารย์ที่ปรึกษา | อ.ดร.ภัคพร เสาร์ฝั้น |

AIMSlog (Asset Information Management System) ช่วยเจ้าหน้าที่พัสดุของสาขาจัดเก็บข้อมูลครุภัณฑ์
ดูว่าครุภัณฑ์แต่ละชิ้นใครถือครองและอยู่ที่ไหน นำเข้าข้อมูลจากไฟล์ Excel ของคณะ ตรวจนับประจำปีด้วย QR Code
โดยมีกรรมการประจำรอบ และออกรายงานสรุปเป็น Excel หรือ PDF

## สารบัญ

1. [ความสามารถของระบบ](#1-ความสามารถของระบบ)
2. [Directory Tree](#2-directory-tree)
3. [สิ่งที่ต้องติดตั้งไว้ก่อน](#3-สิ่งที่ต้องติดตั้งไว้ก่อน)
4. [วิธีติดตั้งและตั้งค่า](#4-วิธีติดตั้งและตั้งค่า)
5. [วิธีติดตั้งโปรแกรมผลงาน (รันบนเครื่อง)](#5-วิธีติดตั้งโปรแกรมผลงาน-รันบนเครื่อง)
6. [วิธีใช้งาน](#6-วิธีใช้งาน)
7. [การทดสอบ](#7-การทดสอบ)
8. [การ Deploy](#8-การ-deploy)
9. [คำสั่งสำหรับผู้ดูแลระบบ](#9-คำสั่งสำหรับผู้ดูแลระบบ)
10. [เอกสารอื่นใน Repository นี้](#10-เอกสารอื่นใน-repository-นี้)

---

## 1. ความสามารถของระบบ

- **ทะเบียนครุภัณฑ์:** เพิ่ม แก้ไข ค้นหา กรอง เรียงลำดับ พร้อมประวัติการเปลี่ยนแปลงทุกครั้ง (ใคร แก้อะไร เมื่อไหร่)
  ลบแบบ soft delete (ย้ายไปถังขยะ กู้คืนได้)
- **นำเข้าจาก Excel 2 ขั้น:** เลือกได้หลายชีต จับคู่คอลัมน์เองได้ (แต่ละปีชื่อคอลัมน์ไม่เหมือนกัน)
  ดูผลเทียบกับระบบก่อน (ใหม่ / ตรงกัน / ต่างกัน / หายจากไฟล์) แล้วจึงนำเข้า และเก็บค่าดิบจาก Excel ไว้ครบทุกคอลัมน์
- **QR Code:** พิมพ์สติกเกอร์ QR ติดครุภัณฑ์ สแกนด้วยกล้องมือถือเพื่อเข้าหน้าครุภัณฑ์ชิ้นนั้น
- **ตรวจนับเป็นรอบ:** ผู้ดูแลระบบเปิดรอบและแต่งตั้งกรรมการ กรรมการบันทึกผลทีละชิ้น ทั้งห้อง หรือเลือกหลายชิ้น
  ดูความคืบหน้าแบบ real-time (polling ทุก 3 วินาที) และปิดรอบเพื่อล็อกผล
- **รายงาน:** สรุปตามงบประมาณ × สถานะ และรายละเอียดรายชิ้น ส่งออก Excel หรือพิมพ์เป็น PDF
- **สิทธิ์ 3 ระดับ:** `admin` ผู้ดูแลระบบ · `staff` เจ้าหน้าที่ (แก้ไขได้ ลบไม่ได้) · `user` ผู้ใช้ปกติ (ดูอย่างเดียว)
- **ความปลอดภัย:** JWT ใน httpOnly cookie + CSRF (double-submit), ล็อกบัญชีเมื่อใส่รหัสผิด 5 ครั้ง,
  จำกัดต่อ IP, MFA แบบ TOTP พร้อมรหัสสำรอง, บันทึกประวัติการเข้าใช้ 180 วัน, บังคับเปลี่ยนรหัสชั่วคราว
- **ผู้ดูแลระบบ:** จัดการผู้ใช้ ถังขยะ บันทึกกิจกรรม ดาวน์โหลดไฟล์สำรองข้อมูล

### เทคโนโลยีที่ใช้

| ส่วน | เทคโนโลยี |
|---|---|
| Frontend | React 18, Vite 5, React Router 6, Tailwind CSS 3, Axios, qrcode.react, xlsx |
| Backend | Node.js, Express 5, Mongoose 9, JWT (jsonwebtoken), bcrypt, otplib (TOTP), multer, xlsx |
| ฐานข้อมูล | MongoDB (MongoDB Atlas) |
| ทดสอบ | `node --test` (unit, HTTP, integration, security) + mongodb-memory-server |
| Deploy | Frontend บน Vercel, Backend บน Render |

---

## 2. Directory Tree

```text
2569-1-cs403-final-submission-68-2_45_pkp-r2/
├── README.md                       ไฟล์นี้
├── CLAUDE.md                       บันทึก requirement และข้อตกลงทางเทคนิคของโครงงาน
├── .gitignore
│
├── demo/
│   └── 69-1_CS403_68-2_45_pkp-r2_demo_link.txt     ลิงก์วิดีโอสาธิต
│
├── final_reports/
│   ├── 69-1_CS403_68-2_45_pkp-r2.pdf               รายงานฉบับสมบูรณ์
│   ├── 69-1_CS403_68-2_45_pkp-r2_abstract_th.txt   บทคัดย่อภาษาไทย
│   └── 69-1_CS403_68-2_45_pkp-r2_abstract_en.txt   บทคัดย่อภาษาอังกฤษ
│
├── docs/
│   ├── API.md                                      เอกสาร API ทุก endpoint
│   └── aimslog.postman_collection.json             Postman collection สำหรับทดสอบ API
│
├── backend/                        Backend (Node.js + Express + MongoDB)
│   ├── .env.example                ตัวอย่างไฟล์ตั้งค่า (คัดลอกเป็น .env)
│   ├── package.json
│   ├── samples/                    ไฟล์ Excel ตัวอย่างสำหรับทดลองนำเข้า + สคริปต์สร้างไฟล์ตัวอย่าง
│   │   ├── sample-import.xlsx
│   │   ├── demo/                   ไฟล์สาธิต 2 ปี (รูปแบบมาตรฐาน และรูปแบบคอลัมน์ใหม่)
│   │   ├── make-sample.js
│   │   └── make-demo.js
│   ├── src/
│   │   ├── app.js                  จุดเริ่มต้นของเซิร์ฟเวอร์ (ตั้งค่า middleware + mount routes)
│   │   ├── seed.js                 สร้างผู้ใช้เริ่มต้นและตารางงบประมาณ
│   │   ├── config/                 ตั้งค่า DNS
│   │   ├── constants/              roles.js, status.js (สิทธิ์และสถานะครุภัณฑ์)
│   │   ├── controllers/            asset, auth, import, inspection, report, user, backup, activity, loginLog
│   │   ├── middleware/             auth.middleware.js (JWT/CSRF/role), upload.middleware.js (multer)
│   │   ├── models/                 Asset, AssetHistory, Budget, Inspection, InspectionItem, LoginLog, User
│   │   ├── routes/                 กำหนดเส้นทาง /api/*
│   │   ├── services/               ตรรกะหลัก เช่น import, importCompare, inspection, budget, security
│   │   ├── scripts/                reset-password.js, clean-inspections.js
│   │   └── utils/                  แยกเลขครุภัณฑ์ (assetCode.js) และฟังก์ชันช่วยอื่นๆ
│   └── test/                       core, http, importCompare, inspection, integration, security
│
└── aimslog-frontend/
    └── frontend/                   Frontend (React + Vite + Tailwind)
        ├── .env.example
        ├── index.html
        ├── package.json
        ├── vite.config.js          proxy /api ไป backend ตอนพัฒนา
        ├── vercel.json             rewrites /api ไป backend บน Render ตอน deploy
        ├── tailwind.config.js
        ├── public/                 โลโก้
        └── src/
            ├── main.jsx, App.jsx   จุดเริ่มต้นและ routes ทั้งหมด
            ├── pages/              หน้าจอ (Login, Dashboard, ครุภัณฑ์, นำเข้า, ตรวจนับ, รายงาน, ผู้ใช้ ฯลฯ)
            ├── components/         ส่วนประกอบ UI, Layout, ProtectedRoute, RoleRoute
            ├── services/           ชั้นเรียก API (axios) ทั้งหมด
            ├── context/, hooks/    สถานะล็อกอิน, polling, debounce
            ├── data/               เมนู, สิทธิ์, สีและชื่อสถานะ
            └── utils/              format, jwt, reportExport
```

---

## 3. สิ่งที่ต้องติดตั้งไว้ก่อน

| โปรแกรม | หมายเหตุ |
|---|---|
| Git | สำหรับ clone repository |
| Node.js 20 ขึ้นไป (แนะนำรุ่น LTS) และ npm | รันทั้ง backend และ frontend |
| MongoDB | ใช้ได้ 2 แบบ: [MongoDB Atlas](https://www.mongodb.com/atlas) (แบบฟรีพอ) หรือ MongoDB ที่ติดตั้งในเครื่อง |
| เบราว์เซอร์ | Chrome, Edge หรือ Firefox รุ่นใหม่ |

ถ้าใช้ MongoDB Atlas ให้สร้าง Cluster, สร้าง Database User และเพิ่ม IP ของเครื่องใน Network Access ก่อน
แล้วคัดลอก Connection String (`mongodb+srv://...`) มาใช้ในขั้นตอนถัดไป
ถ้าใช้ MongoDB ในเครื่อง ใช้ `mongodb://localhost:27017/aimslog`

---

## 4. วิธีติดตั้งและตั้งค่า

### 4.1 Clone repository

```bash
git clone <CSAR-Repository-URL> 2569-1-cs403-final-submission-68-2_45_pkp-r2
cd 2569-1-cs403-final-submission-68-2_45_pkp-r2
```

### 4.2 ตั้งค่า Backend

```bash
cd backend
npm install
cp .env.example .env        # Windows (cmd): copy .env.example .env
```

เปิดไฟล์ `.env` แล้วแก้ค่าดังนี้

| ตัวแปร | จำเป็น | ความหมาย |
|---|---|---|
| `MONGO_URI` | ใช่ | Connection String ของ MongoDB |
| `JWT_SECRET` | ใช่ | ข้อความสุ่มยาวๆ สำหรับเซ็น JWT (ถ้าไม่ตั้ง เซิร์ฟเวอร์จะไม่เริ่มทำงาน) |
| `PORT` | ไม่ | พอร์ตของ API (ค่าเริ่มต้น `4000`) |
| `SESSION_HOURS` | ไม่ | อายุ session เป็นชั่วโมง (ค่าในไฟล์ตัวอย่าง `8`) |
| `FRONTEND_ORIGIN` | ไม่ | โดเมนของ Frontend คั่นด้วย `,` ใช้เมื่อเรียก API ข้ามโดเมนตรงๆ (ค่าเริ่มต้น `http://localhost:5173`) |
| `NODE_ENV` | ไม่ | ตั้งเป็น `production` บนเซิร์ฟเวอร์จริง เพื่อให้ cookie เป็น Secure |
| `DNS_SERVERS` | ไม่ | ถ้าเจอ error `querySrv ECONNREFUSED` ให้ตั้งเป็น `8.8.8.8,1.1.1.1` |
| `SEED_ADMIN_PASSWORD`, `SEED_USER_PASSWORD` | ไม่ | รหัสผ่านเริ่มต้นของผู้ใช้ที่ `npm run seed` สร้าง (ถ้าไม่ตั้งใช้ `123456`) |

สร้างค่า `JWT_SECRET` แบบสุ่มได้ด้วยคำสั่ง

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

> ห้าม commit ไฟล์ `.env` ขึ้น GitHub (ถูกกันไว้ใน `.gitignore` แล้ว)

สร้างข้อมูลเริ่มต้น (ผู้ใช้ทดสอบ + ตารางงบประมาณ) ครั้งแรกเพียงครั้งเดียว รันซ้ำได้โดยไม่สร้างซ้ำ

```bash
npm run seed
```

### 4.3 ตั้งค่า Frontend

```bash
cd ../aimslog-frontend/frontend
npm install
```

ปกติไม่ต้องตั้งค่าเพิ่ม เพราะหน้าเว็บเรียก `/api` ผ่าน proxy ของ Vite ไปที่ `http://localhost:4000`
ถ้า backend รันคนละพอร์ตหรือคนละเครื่อง ให้ตั้งตัวแปรสภาพแวดล้อม `VITE_PROXY_TARGET` เช่น

```bash
VITE_PROXY_TARGET=http://localhost:5000 npm run dev
```

---

## 5. วิธีติดตั้งโปรแกรมผลงาน (รันบนเครื่อง)

เปิด Terminal 2 หน้าต่าง

**หน้าต่างที่ 1 — Backend**

```bash
cd backend
npm run dev
```

เมื่อขึ้นข้อความ `MongoDB connected!` และ `Server running at http://localhost:4000` แปลว่าพร้อมใช้งาน
ตรวจสอบได้ที่ <http://localhost:4000/api/health> ซึ่งควรตอบ `"database": "connected"`

**หน้าต่างที่ 2 — Frontend**

```bash
cd aimslog-frontend/frontend
npm run dev
```

เบราว์เซอร์จะเปิดที่ <http://localhost:5173> (ถ้าไม่เปิดเอง ให้เปิดลิงก์นี้ด้วยตนเอง)

รันแบบ production build ของ Frontend (ไม่บังคับ)

```bash
npm run build
npm run preview
```

---

## 6. วิธีใช้งาน

### 6.1 เข้าสู่ระบบครั้งแรก

`npm run seed` สร้างบัญชีทดสอบ 2 บัญชี (รหัสผ่านเริ่มต้นตามที่ตั้งใน `.env` หรือ `123456`)

| Username | สิทธิ์ | ใช้ทำอะไร |
|---|---|---|
| `admin` | ผู้ดูแลระบบ | ทำได้ทุกอย่าง |
| `staff` | ผู้ใช้ปกติ (`user`) | ดูอย่างเดียว ผู้ดูแลระบบปรับเป็นเจ้าหน้าที่ได้ที่หน้า "จัดการผู้ใช้" |

ระบบจะบังคับให้เปลี่ยนรหัสผ่านทันทีที่เข้าสู่ระบบครั้งแรก
แนะนำให้เปิดการยืนยันตัวตน 2 ขั้น (MFA) ที่หน้า "โปรไฟล์" และเก็บรหัสสำรองไว้
ถ้ากรอกรหัสผ่านผิดติดกัน 5 ครั้ง บัญชีจะถูกล็อก 15 นาที

### 6.2 เมนูและสิทธิ์

| เมนู | admin | staff | user |
|---|:-:|:-:|:-:|
| Dashboard, ครุภัณฑ์ (ดู/ค้นหา), รายงาน, คู่มือการใช้งาน | ✅ | ✅ | ✅ |
| เพิ่ม/แก้ไขครุภัณฑ์, นำเข้า Excel, พิมพ์ QR, ปิดรอบตรวจนับ | ✅ | ✅ | ❌ |
| ตรวจนับ (บันทึกผล) | ✅ | เฉพาะที่เป็นกรรมการของรอบ | ❌ |
| ลบครุภัณฑ์, ถังขยะ/สำรองข้อมูล, เปิดรอบ + แต่งตั้งกรรมการ | ✅ | ❌ | ❌ |
| จัดการผู้ใช้, บันทึกกิจกรรม, ประวัติการเข้าใช้ | ✅ | ❌ | ❌ |

### 6.3 ขั้นตอนใช้งานหลัก

1. **นำเข้าข้อมูล** (admin/staff) เมนู "นำเข้า Excel" เลือกไฟล์ `.xlsx` → ตรวจการจับคู่คอลัมน์ → ดูผลเทียบกับระบบ → กด "นำเข้า"
   ลองใช้ไฟล์ตัวอย่างใน `backend/samples/` ได้ (`sample-import.xlsx` หรือไฟล์ใน `samples/demo/`)
2. **ค้นหาและแก้ไขครุภัณฑ์** เมนู "ครุภัณฑ์" ค้นหาด้วยเลขครุภัณฑ์ ชื่อ สถานที่ หรือผู้ถือครอง กรองตามสถานะ งบ ปี
   กดรายการเพื่อดูรายละเอียด ประวัติ และ QR Code
3. **พิมพ์ QR** (admin/staff) เมนูครุภัณฑ์ → พิมพ์ QR เลือกชิ้นที่ยังไม่ได้พิมพ์หรือกรองตามห้อง แล้วติดสติกเกอร์ที่ตัวครุภัณฑ์
4. **เปิดรอบตรวจนับ** (admin) เมนู "ตรวจนับ" → "เริ่มรอบตรวจนับใหม่" → ระบุปีงบประมาณ → เลือกกรรมการ → ยืนยัน
5. **ตรวจนับ** (กรรมการ) สแกน QR หรือค้นหาครุภัณฑ์ เลือกผลตรวจ แล้วกด "บันทึก" และ "ยืนยันบันทึก"
   ผล "จำหน่ายแล้ว" และ "หาไม่พบ" ต้องมีหมายเหตุ ตรวจทีละหลายชิ้นหรือทั้งห้องได้ และแก้ผลได้จนกว่าจะปิดรอบ
6. **ปิดรอบ** (admin/staff) ที่หน้าตรวจนับ เมื่อปิดแล้วผลถูกล็อก
7. **ออกรายงาน** เมนู "รายงาน" กรองตามปี ห้อง สถานะ แล้วกด "ส่งออก Excel" หรือ "พิมพ์ / PDF"
   (เลือก "บันทึกเป็น PDF" ในหน้าต่างพิมพ์ของเบราว์เซอร์)

รายละเอียดทุกขั้นตอนอยู่ในเมนู **"คู่มือการใช้งาน"** ภายในระบบ (แสดงเฉพาะหัวข้อที่สิทธิ์ของผู้ใช้ทำได้)

### 6.4 สถานะครุภัณฑ์

| สถานะ | ความหมาย |
|---|---|
| ปกติ | ใช้งานได้ตามปกติ |
| ชำรุด | ชำรุด |
| เสื่อมสภาพ | หมดความจำเป็น |
| หาไม่พบ | ไม่พบพัสดุ ต้องมีหมายเหตุ |
| จำหน่ายแล้ว | ตัดโอน/จำหน่าย ต้องมีหมายเหตุ ไม่นับในยอดสาขา |
| ข้อมูลซ้ำ / ข้อมูลบางส่วนผิด / ไม่ใช่ครุภัณฑ์หน่วยงาน | ปัญหาข้อมูลจากไฟล์คณะ แสดงบนหน้าจอ ไม่เข้ารอบตรวจ และไม่ออกในรายงานที่พิมพ์หรือส่งออก |

เลขครุภัณฑ์ซ้ำกันได้ ระบบใช้ `_id` เป็นตัวระบุชิ้น (และเป็นค่าใน QR Code)
รูปแบบเลข เช่น `วทท-8พ-57-1/80` = คณะ 8, งบ `พ` (งบพิเศษ), ปี 57, ชิ้นที่ 1 จาก 80

---

## 7. การทดสอบ

```bash
cd backend
npm test                    # unit + HTTP + integration + security
npm run test:integration    # เฉพาะ integration
```

เทสต์แบบ integration ใช้ MongoDB ชั่วคราวผ่าน `mongodb-memory-server` ครั้งแรกจะดาวน์โหลดตัว MongoDB มาเก็บไว้
ถ้าเปิดไม่ได้ เทสต์ส่วนนั้นจะถูกข้าม

ทดสอบ API ด้วย Postman: นำเข้า `docs/aimslog.postman_collection.json` (วิธีใช้อยู่ท้ายไฟล์ `docs/API.md`)

---

## 8. การ Deploy

ระบบที่ติดตั้งใช้งานจริง: <https://aimslog.vercel.app> (Frontend บน Vercel, Backend บน Render)

ระบบ deploy แบบแยกส่วน (ไม่มีไฟล์ config ของ Render ใน repository ให้ตั้งค่าผ่านหน้าเว็บของแต่ละบริการ)
ตามค่าที่แนะนำด้านล่าง

| ส่วน | บริการ | ข้อมูลสำคัญ |
|---|---|---|
| Frontend | Vercel | Root Directory = `aimslog-frontend/frontend` · ไฟล์ `vercel.json` ส่งต่อ `/api/*` ไป Backend บน Render และส่งทุกเส้นทางอื่นไป `index.html` |
| Backend | Render | Build `npm install` · Start `npm start` · Root Directory = `backend` |
| ฐานข้อมูล | MongoDB Atlas | ตั้ง `MONGO_URI` ใน Environment ของ Render |

ตั้งค่า Environment Variables บน Render ให้ครบ: `MONGO_URI`, `JWT_SECRET`, `NODE_ENV=production`, `FRONTEND_ORIGIN`
ถ้าเปลี่ยนที่อยู่ของ Backend ให้แก้ปลายทางใน `aimslog-frontend/frontend/vercel.json` ให้ตรงกัน

หมายเหตุ: บริการแบบฟรีของ Render จะหยุดเซิร์ฟเวอร์เมื่อไม่มีการใช้งาน การเปิดเว็บครั้งแรกของวันอาจช้าประมาณ 30–60 วินาที

---

## 9. คำสั่งสำหรับผู้ดูแลระบบ

รันในโฟลเดอร์ `backend/`

```bash
npm run seed                              # สร้างผู้ใช้เริ่มต้น + ตารางงบประมาณ
npm run reset-password -- <username>      # กู้รหัสฉุกเฉิน: สุ่มรหัสชั่วคราว + บังคับเปลี่ยนตอน login
npm run clean-inspections                 # แสดงรายการรอบตรวจนับ (ไม่ใส่ argument = แค่แสดงรายการ)
npm run clean-inspections -- <id>         # ล้างรอบตรวจนับทดสอบรอบเดียว (คืนสถานะก่อนเปิดรอบ)
npm run clean-inspections -- --all        # ล้างทุกรอบ
node samples/make-sample.js               # สร้างไฟล์ตัวอย่างสำหรับทดสอบนำเข้า
node samples/make-demo.js                 # สร้างไฟล์สาธิต 2 ปีใน samples/demo/
```

สำรองข้อมูล: ผู้ดูแลระบบดาวน์โหลดไฟล์สำรองทั้งระบบเป็น Excel ได้ที่เมนู "ถังขยะ / สำรองข้อมูล"
(MongoDB Atlas แบบฟรีไม่สำรองข้อมูลอัตโนมัติ แนะนำให้ดาวน์โหลดทุกเดือนและก่อนนำเข้าข้อมูลทุกครั้ง)

---

## 10. เอกสารอื่นใน Repository นี้

| ไฟล์ | เนื้อหา |
|---|---|
| `final_reports/` | รายงานฉบับสมบูรณ์ (PDF) และบทคัดย่อภาษาไทย/อังกฤษ |
| `demo/` | ไฟล์ข้อความที่เก็บลิงก์วิดีโอสาธิตการติดตั้งและใช้งาน |
| `docs/API.md` | API Contract ของทุก endpoint (สิทธิ์ รูปแบบ request/response และ error) |
| `docs/aimslog.postman_collection.json` | Postman collection |
| `CLAUDE.md` | requirement จากการสัมภาษณ์ผู้ใช้และข้อตกลงทางเทคนิค |
