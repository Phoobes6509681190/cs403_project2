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

ต้องมี Node.js 20 ขึ้นไป และฐานข้อมูล MongoDB อย่างใดอย่างหนึ่ง ให้เลือกวิธี A หรือ B

### ตั้งค่า MongoDB

**วิธี A: MongoDB ในเครื่อง (ฟรี แนะนำ)**

ติดตั้ง [MongoDB Community Server](https://www.mongodb.com/try/download/community) แล้วเปิดบริการให้ทำงาน หรือใช้ Docker

```bash
docker run -d --name aimslog-mongo -p 27017:27017 mongo:7
```

ค่า `MONGO_URI` ที่ใช้คือ `mongodb://localhost:27017/aimslog`

**วิธี B: MongoDB Atlas (บริการบนคลาวด์)**

Atlas มีแผนฟรี (Tier: FREE, พื้นที่ 512 MB) ต้องเลือกแผนนี้เอง ถ้าหน้า Deploy your cluster เลือก M30 ไว้เป็นค่าเริ่มต้น อย่ากด Create Deployment เพราะคิดเงินรายชั่วโมง ถ้าหาแผนฟรีไม่เจอให้ใช้วิธี A แทน

1. สมัครและเข้าสู่ระบบที่ [mongodb.com/atlas](https://www.mongodb.com/atlas)
2. สร้าง cluster: ที่หน้า Project Overview กด **Create** เลือกแผนฟรี **M0** เลือก Provider และ Region ตั้งชื่อ cluster แล้วกด **Create**
3. สร้าง database user: ในหน้า Security Quickstart ที่ขึ้นมา ใส่ Username และ Password (หรือใช้รหัสที่ Atlas สุ่มให้) แล้วกด **Create Database User** จดรหัสผ่านไว้ เพราะดูย้อนหลังไม่ได้ ควรใช้ตัวอักษรกับตัวเลขเท่านั้น ถ้ามีอักขระพิเศษต้องแปลงในขั้นที่ 6 (ดูหมายเหตุด้านล่าง)
4. อนุญาต IP: ในหน้าเดียวกันกด **Add My Current IP Address** แล้วกด **Finish and Close** ถ้าภายหลังเปลี่ยนเครือข่าย (เช่น ย้ายจากบ้านไปมหาวิทยาลัย) ให้เพิ่ม IP ใหม่ที่ **Add IP access** ในแถบ Quick actions ของหน้า Project Overview หรือที่เมนู **Security > Database & Network Access** ฝั่งซ้าย
5. ขอ connection string: ที่เมนู **Database > Clusters** กด **Connect** ที่ cluster เลือก **Drivers** แล้วคัดลอก connection string ที่ขึ้นต้นด้วย `mongodb+srv://`
6. แก้ connection string ให้ครบ 2 จุด
   - แทน `<password>` (หรือ `<db_password>`) ด้วยรหัสผ่านจริง ไม่ต้องเหลือเครื่องหมาย `<` `>`
   - เติมชื่อฐานข้อมูล `/aimslog` ต่อจาก `.mongodb.net` และก่อนเครื่องหมาย `?`

   ```
   ก่อน: mongodb+srv://myuser:<password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority
   หลัง: mongodb+srv://myuser:MyPass123@cluster0.abcde.mongodb.net/aimslog?retryWrites=true&w=majority
   ```

   ชื่อฐานข้อมูลตั้งเองได้ ระบบจะสร้างให้เมื่อมีข้อมูลชุดแรก
7. นำสตริงที่แก้แล้วไปใส่เป็นค่า `MONGO_URI` ในไฟล์ `backend/.env` (ขั้นตอนอยู่ในหัวข้อ Backend ด้านล่าง)

หมายเหตุ: ถ้ารหัสผ่านมีอักขระพิเศษ ต้องแปลงก่อนใส่ เช่น `@` เป็น `%40` และ `:` เป็น `%3A` ถ้าไม่อยากแปลง ให้ไปที่ **Security > Database & Network Access** แล้วตั้งรหัสผ่านใหม่ที่เป็นตัวอักษรกับตัวเลข

**ตรวจว่าเชื่อมต่อได้** หลังตั้งค่า `.env` และรัน `npm run dev` แล้ว เปิด `http://localhost:4000/api/health` ต้องเห็น `"database": "connected"`

| อาการ | สาเหตุและวิธีแก้ |
|---|---|
| ค้างแล้ว timeout (`ReplicaSetNoPrimary`, `Server selection timed out`) | IP ของเครื่องยังไม่อยู่ใน Network Access ให้เพิ่ม |
| `bad auth` หรือ `Authentication failed` | username หรือรหัสผ่านใน `MONGO_URI` ไม่ตรงกับ database user หรือรหัสมีอักขระพิเศษที่ยังไม่แปลง |
| `querySrv ECONNREFUSED` | เครือข่ายบล็อก DNS ให้ตั้ง `DNS_SERVERS=8.8.8.8,1.1.1.1` ใน `.env` |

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
