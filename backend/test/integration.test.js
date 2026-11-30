// Integration test: รัน API จริงกับ MongoDB ชั่วคราว (mongodb-memory-server)
// - สร้างฐานข้อมูลใหม่ทุกครั้ง แล้วลบทิ้งตอนจบ — ไม่แตะข้อมูลใน Atlas
// - ครั้งแรกจะดาวน์โหลดตัว MongoDB (~100–500 MB) แล้วเก็บ cache ไว้ใช้ครั้งต่อไป
// - ถ้าเครื่องไหนดาวน์โหลด/เปิด MongoDB ไม่ได้ ชุดทดสอบนี้จะถูกข้าม (ไม่นับว่า fail)
// รัน: npm test   หรือเฉพาะชุดนี้: npm run test:integration
const test = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");

process.env.JWT_SECRET = "integration-test-secret";

const SAMPLE = fs.readFileSync(path.join(__dirname, "../samples/sample-import.xlsx"));
const PASS = "Passw0rd!";

// ---------- helpers ----------
let base;
async function api(method, url, { token, body, form } = {}) {
  const headers = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(body);
  }
  const res = await fetch(`${base}${url}`, { method, headers, body: payload });
  const type = res.headers.get("content-type") || "";
  const data = type.includes("application/json") ? await res.json() : await res.arrayBuffer();
  return { status: res.status, data, headers: res.headers };
}

async function login(username, password = PASS) {
  const res = await api("POST", "/auth/login", { body: { username, password } });
  const cookie = (res.headers.getSetCookie?.() || []).find((c) => c.startsWith("token="));
  return { ...res, token: cookie ? cookie.split(";")[0].slice("token=".length) : null };
}

const fileForm = (buf, name = "sample.xlsx", fields = {}) => {
  const fd = new FormData();
  fd.append("file", new Blob([buf]), name);
  for (const [k, v] of Object.entries(fields)) fd.append(k, typeof v === "string" ? v : JSON.stringify(v));
  return fd;
};

function makeXlsx(aoa) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), "S");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
}

// ---------- the suite ----------
test("integration: API + MongoDB", { timeout: 10 * 60 * 1000 }, async (t) => {
  let mongod, server;
  try {
    const { MongoMemoryServer } = require("mongodb-memory-server");
    mongod = await MongoMemoryServer.create();
  } catch (e) {
    t.skip(`ข้าม: เปิด MongoDB ชั่วคราวไม่ได้ (${e.message.split("\n")[0]})`);
    return;
  }

  const User = require("../src/models/User");
  const { ensureDefaultBudgets } = require("../src/services/budget.service");
  const app = require("../src/app");

  await mongoose.connect(mongod.getUri("aimslog-test"));
  await ensureDefaultBudgets();
  const hash = await bcrypt.hash(PASS, 10);
  await User.create([
    { username: "admin", name: "เจ้าหน้าที่พัสดุ", role: "admin", password: hash },
    { username: "member", name: "กรรมการ ก", role: "staff", password: hash },
    { username: "holder", name: "อ.ผู้ถือครอง", role: "user", password: hash },
    { username: "other", name: "บุคลากรอื่น", role: "user", password: hash },
    { username: "admin2", name: "Admin สำรอง", role: "admin", password: hash }
  ]);

  server = app.listen(0);
  await new Promise((r) => server.once("listening", r));
  base = `http://127.0.0.1:${server.address().port}/api`;

  t.after(async () => {
    server?.close();
    await mongoose.disconnect();
    await mongod?.stop();
  });

  const tok = {};
  const ids = {};

  await t.test("health: ต่อฐานข้อมูลแล้ว", async () => {
    const r = await api("GET", "/health");
    assert.strictEqual(r.data.database, "connected");
  });

  await t.test("login: ได้ JWT, รหัสผิดได้ 401", async () => {
    for (const u of ["admin", "member", "holder", "other", "admin2"]) {
      const r = await login(u);
      assert.strictEqual(r.status, 200, `login ${u}`);
      assert.ok(r.token, `cookie token ของ ${u}`);
      tok[u] = r.token;
      ids[u] = r.data.user.id;
    }
    assert.strictEqual((await login("admin", "wrong")).status, 401);
    const me = await api("GET", "/auth/me", { token: tok.admin });
    assert.strictEqual(me.data.user.role, "admin");
  });

  await t.test("import ครั้งแรก: preview แล้วบันทึก 22 รายการ", async () => {
    const p = await api("POST", "/assets/import/preview", { token: tok.admin, form: fileForm(SAMPLE) });
    assert.strictEqual(p.status, 200);
    assert.strictEqual(p.data.totalRows, 22);
    assert.strictEqual(p.data.newRows, 22);
    assert.strictEqual(p.data.sameRows, 0);
    assert.deepStrictEqual(p.data.unknownBudgets, []);

    const c = await api("POST", "/assets/import", { token: tok.admin, form: fileForm(SAMPLE) });
    assert.strictEqual(c.status, 200);
    assert.strictEqual(c.data.successCount, 22);
    assert.strictEqual(c.data.failedRows.length, 0);
  });

  await t.test("รายการ: ค้นหาบางส่วน / กรองสถานะ / งบอ่านจากเลข / เก็บค่าดิบ", async () => {
    const all = await api("GET", "/assets?perPage=100", { token: tok.admin });
    assert.strictEqual(all.data.total, 22);
    assert.ok(all.data.items.every((a) => a.budget === "งบพิเศษ"));

    const tr = await api("GET", "/assets?status=transferred", { token: tok.admin });
    assert.strictEqual(tr.data.total, 16);

    const q = await api("GET", `/assets?q=${encodeURIComponent("57-13/")}`, { token: tok.admin });
    assert.strictEqual(q.data.total, 1);
    ids.asset13 = q.data.items[0].id;
    assert.strictEqual(q.data.items[0].location.room, "107");

    const Asset = require("../src/models/Asset");
    const raw = await Asset.findById(ids.asset13).lean();
    assert.strictEqual(raw.legacy["สภาพ"], "ปกติ", "เก็บค่าดิบจาก Excel ใน legacy");
  });

  await t.test("QR: พิมพ์เฉพาะชิ้นที่ยังไม่เคยพิมพ์ แล้วทำเครื่องหมายว่าพิมพ์แล้ว", async () => {
    const first = await api("GET", "/assets?qr=unprinted&perPage=100", { token: tok.admin });
    assert.strictEqual(first.data.total, 22);
    assert.strictEqual(first.data.qrUnprinted, 6, "นับเฉพาะที่ยังอยู่ในสาขา (ไม่รวมตัดโอน)");
    const ids = first.data.items.slice(0, 5).map((a) => a.id);
    const m = await api("POST", "/assets/qr-printed", { token: tok.admin, body: { ids } });
    assert.strictEqual(m.data.updated, 5);
    const after = await api("GET", "/assets?qr=unprinted&perPage=100", { token: tok.admin });
    assert.strictEqual(after.data.total, 17);
    assert.ok(!after.data.items.some((a) => ids.includes(a.id)));
    assert.strictEqual((await api("POST", "/assets/qr-printed", { token: tok.other, body: { ids } })).status, 403);
  });

  await t.test("user ทั่วไปแก้ไข/นำเข้าไม่ได้ (403)", async () => {
    const r = await api("PUT", `/assets/${ids.asset13}`, { token: tok.other, body: { status: "broken" } });
    assert.strictEqual(r.status, 403);
    const i = await api("POST", "/assets/import/preview", { token: tok.other, form: fileForm(SAMPLE) });
    assert.strictEqual(i.status, 403);
  });

  await t.test("import ซ้ำไฟล์เดิม: ตรงกันทั้งหมด", async () => {
    const p = await api("POST", "/assets/import/preview", { token: tok.admin, form: fileForm(SAMPLE) });
    assert.strictEqual(p.data.newRows, 0);
    assert.strictEqual(p.data.sameRows, 22);
    assert.strictEqual(p.data.changedTotal, 0);
  });

  await t.test("แก้เฉพาะช่องห้อง → import เห็นว่าต่าง และอัปเดตกลับตามไฟล์ + เก็บประวัติ", async () => {
    const u = await api("PUT", `/assets/${ids.asset13}`, {
      token: tok.admin,
      body: { location: { building: "บร.2", floor: "1", room: "110", label: "" } }
    });
    assert.strictEqual(u.status, 200);
    assert.strictEqual(u.data.room, "บร.2 ชั้น 1 ห้อง 110", "ประกอบช่องระบุสถานที่ให้ใหม่");

    const p = await api("POST", "/assets/import/preview", { token: tok.admin, form: fileForm(SAMPLE) });
    assert.strictEqual(p.data.changedTotal, 1);
    const row = p.data.rows.find((r) => r.kind === "changed");
    assert.strictEqual(row.was.room, "110");

    const c = await api("POST", "/assets/import", { token: tok.admin, form: fileForm(SAMPLE) });
    assert.strictEqual(c.data.updatedCount, 1);

    const a = await api("GET", `/assets/${ids.asset13}`, { token: tok.admin });
    assert.strictEqual(a.data.location.room, "107");

    const h = await api("GET", `/assets/${ids.asset13}/history`, { token: tok.admin });
    assert.ok(h.data.items.some((x) => x.action === "import" && x.summary.includes("อัปเดตจาก Excel")));
    assert.ok(h.data.items.some((x) => x.action === "update"), "การแก้ด้วยมือก็มีประวัติ");
  });

  await t.test("งบที่ไม่รู้จัก: แจ้งตอน preview และจำชื่องบหลังบันทึก (ไม่แปลงเป็นงบใหม่)", async () => {
    const buf = makeXlsx([
      ["รหัสสินทรัพย์อ้างอิง", "ชื่อสินทรัพย์", "สภาพ"],
      ["วทท-8ค-50-1/2", "โต๊ะทำงาน", "ปกติ"],
      ["วทท-8ค-50-2/2", "โต๊ะทำงาน", "เสียบางส่วน"]
    ]);
    const p = await api("POST", "/assets/import/preview", { token: tok.admin, form: fileForm(buf) });
    assert.deepStrictEqual(p.data.unknownBudgets.map((b) => b.abbr), ["ค"]);
    assert.deepStrictEqual(p.data.unknownStatuses.map((s) => s.label), ["เสียบางส่วน"]);

    const c = await api("POST", "/assets/import", {
      token: tok.admin,
      form: fileForm(buf, "old.xlsx", { budgetMapping: { ค: "งบคลัง" }, statusMapping: { เสียบางส่วน: "broken" } })
    });
    assert.strictEqual(c.data.successCount, 2);

    const list = await api("GET", `/assets?budget=${encodeURIComponent("งบคลัง")}`, { token: tok.admin });
    assert.strictEqual(list.data.total, 2);
    const b = await api("GET", "/budgets", { token: tok.admin });
    const kh = b.data.items.find((x) => x.abbr === "ค");
    assert.strictEqual(kh.name, "งบคลัง");
    assert.strictEqual(kh.active, false, "งบที่เพิ่มตอน import เป็นงบเดิม");
  });

  await t.test("ผูกบัญชีผู้ถือครองก่อนเปิดรอบ", async () => {
    const q = await api("GET", `/assets?q=${encodeURIComponent("56-3/3")}`, { token: tok.admin });
    ids.held = q.data.items[0].id;
    const r = await api("PUT", `/assets/${ids.held}`, { token: tok.admin, body: { owner: "อ.ผู้ถือครอง", holderUser: ids.holder } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.holderUser, ids.holder);
  });

  await t.test("แถวข้อมูลไม่ครบ: นำเข้าแยกไว้เป็น ข้อมูลบางส่วนผิด, นำเข้าซ้ำไม่สร้างซ้ำ, ขาดทั้งเลขและชื่อไม่นำเข้า", async () => {
    const buf = makeXlsx([
      ["รหัสสินทรัพย์อ้างอิง", "ชื่อสินทรัพย์", "สภาพ"],
      ["", "ชั้นวางเครือข่าย (ยังไม่มีเลข)", "ปกติ"],
      ["วทท-8พ-60-9/9", "", "ปกติ"],
      ["", "", "ปกติ"]
    ]);
    const p = await api("POST", "/assets/import/preview", { token: tok.admin, form: fileForm(buf, "inc.xlsx") });
    assert.strictEqual(p.data.incompleteRows, 2);
    const c = await api("POST", "/assets/import", { token: tok.admin, form: fileForm(buf, "inc.xlsx") });
    assert.strictEqual(c.status, 200);
    assert.strictEqual(c.data.incompleteCount, 2);
    assert.strictEqual(c.data.successCount, 0);
    assert.deepStrictEqual(c.data.failedRows.map((f) => f.reason), ["ไม่มีทั้งเลขครุภัณฑ์และชื่อสินทรัพย์"]);
    const list = await api("GET", "/assets?status=dataerror&perPage=50", { token: tok.admin });
    const mine = list.data.items.filter((a) => a.code.startsWith("ไม่มีเลข") || a.name.startsWith("ไม่มีชื่อ"));
    assert.strictEqual(mine.length, 2);
    const again = await api("POST", "/assets/import", { token: tok.admin, form: fileForm(buf, "inc.xlsx") });
    assert.strictEqual(again.data.incompleteCount, 0, "นำเข้าซ้ำไม่สร้างซ้ำ");
    // ลบทิ้งเพื่อไม่ให้กระทบยอดในเทสต์ถัดไป
    for (const a of mine) await api("DELETE", `/assets/${a.id}`, { token: tok.admin });
  });

  await t.test("บันทึกกิจกรรมแบบสรุป: นำเข้าหลายชิ้นรวมเป็นแถวเดียว", async () => {
    const d = await api("GET", "/activity?action=import", { token: tok.admin });
    assert.ok(d.data.total > 1, "แบบทีละรายการมีหลายแถว");
    const g = await api("GET", "/activity?action=import&group=1", { token: tok.admin });
    assert.strictEqual(g.status, 200);
    assert.strictEqual(g.data.grouped, true);
    const sum = g.data.items.reduce((n, x) => n + x.count, 0);
    assert.strictEqual(sum, d.data.total, "ผลรวมของกลุ่มเท่ากับจำนวนรายการ");
    assert.ok(g.data.items.length < d.data.total);
    assert.ok(g.data.items[0].by && g.data.items[0].day && g.data.items[0].last);
    assert.strictEqual((await api("GET", "/activity?group=1", { token: tok.member })).status, 403);
  });

  await t.test("ตรวจนับ: เปิดรอบ (ไม่รวมตัดโอน), เปิดซ้ำได้ 409", async () => {
    const r = await api("POST", "/inspections", { token: tok.admin, body: { budgetYear: 2569, committee: [{ userId: ids.member }] } });
    assert.strictEqual(r.status, 201);
    ids.round = r.data.id;
    const again = await api("POST", "/inspections", { token: tok.admin, body: { budgetYear: 2569, committee: [{ userId: ids.member }] } });
    assert.strictEqual(again.status, 409);

    const prog = await api("GET", `/inspections/${ids.round}/progress`, { token: tok.admin });
    assert.strictEqual(prog.data.total, 22 - 16 + 2, "6 ชิ้นปกติจากไฟล์แรก + 2 ชิ้นงบคลัง");
    assert.strictEqual(prog.data.checked, 0);
  });

  await t.test("สิทธิ์ตรวจ: ผู้ใช้ปกติตรวจไม่ได้ (รวมของที่ตัวเองถือ), ผู้ดูแลระบบตรวจได้", async () => {
    const oth = await api("POST", `/inspections/${ids.round}/items`, { token: tok.other, body: { assetId: ids.asset13, status: "ok" } });
    assert.strictEqual(oth.status, 403);

    const mine = await api("GET", `/inspections/${ids.round}`, { token: tok.holder });
    assert.strictEqual(mine.data.scope, "none");
    assert.strictEqual(mine.data.items.length, 0);
    assert.strictEqual(mine.data.canInspect, false);
    const self = await api("POST", `/inspections/${ids.round}/items`, { token: tok.holder, body: { assetId: ids.held, status: "ok" } });
    assert.strictEqual(self.status, 403, "ผู้ถือครองตรวจของตัวเองไม่ได้แล้ว");
    const bulk = await api("POST", `/inspections/${ids.round}/bulk`, { token: tok.holder, body: { assetIds: [ids.held], status: "ok" } });
    assert.strictEqual(bulk.status, 403);

    const adm = await api("POST", `/inspections/${ids.round}/items`, { token: tok.admin, body: { assetId: ids.held, status: "ok" } });
    assert.strictEqual(adm.status, 200, "ผู้ดูแลระบบตรวจได้แม้ไม่ได้ถูกแต่งตั้ง");
    assert.strictEqual(adm.data.item.method, "committee");
  });

  await t.test("แต่งตั้งกรรมการได้เฉพาะเจ้าหน้าที่/ผู้ดูแลระบบ", async () => {
    const r = await api("POST", `/inspections/${ids.round}/committee`, { token: tok.admin, body: { members: [ids.holder] } });
    assert.strictEqual(r.status, 400, "ผู้ใช้ปกติเป็นกรรมการไม่ได้");
    const ok = await api("POST", `/inspections/${ids.round}/committee`, { token: tok.admin, body: { members: [ids.member, ids.holder] } });
    assert.strictEqual(ok.status, 200);
    assert.deepStrictEqual(ok.data.committee.map((c) => c.id), [ids.member]);
  });

  await t.test("กรรมการบันทึกผล: สถานะครุภัณฑ์เปลี่ยน + ประวัติ, จำหน่ายแล้ว/หาไม่พบต้องมีหมายเหตุ", async () => {
    const r = await api("POST", `/inspections/${ids.round}/items`, { token: tok.member, body: { assetId: ids.asset13, status: "broken", note: "จอแตก" } });
    assert.strictEqual(r.status, 200);
    const a = await api("GET", `/assets/${ids.asset13}`, { token: tok.admin });
    assert.strictEqual(a.data.status, "broken");
    assert.ok(a.data.lastInspectedAt);

    const bad = await api("POST", `/inspections/${ids.round}/items`, { token: tok.member, body: { assetId: ids.asset13, status: "transferred" } });
    assert.strictEqual(bad.status, 400, "จำหน่ายแล้วต้องมีหมายเหตุ");
  });

  await t.test("เจ้าหน้าที่ (กรรมการ) เติมข้อมูลได้ระหว่างรอบ, ผู้ใช้ปกติแก้ไม่ได้", async () => {
    const r = await api("PUT", `/assets/${ids.asset13}`, { token: tok.member, body: { brand: "DELL" } });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.brand, "DELL");
    const no = await api("PUT", `/assets/${ids.asset13}`, { token: tok.other, body: { brand: "X" } });
    assert.strictEqual(no.status, 403);
  });

  await t.test("ตรวจทั้งห้อง: บันทึกเฉพาะชิ้นที่ยังไม่ตรวจ ไม่ทับผลเดิม", async () => {
    const r = await api("POST", `/inspections/${ids.round}/bulk`, {
      token: tok.member, body: { room: "บร.2 ชั้น 1 ห้อง 107", status: "missing", note: "ห้องรื้อปรับปรุง" }
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.updated, 4, "6 ชิ้นในห้อง 107 - ที่ตรวจแล้ว 2 ชิ้น");

    const a = await api("GET", `/assets/${ids.asset13}`, { token: tok.admin });
    assert.strictEqual(a.data.status, "broken", "ชิ้นที่ตรวจแล้วไม่ถูกทับ");

    const prog = await api("GET", `/inspections/${ids.round}/progress`, { token: tok.admin });
    assert.strictEqual(prog.data.checked, 6);
    assert.strictEqual(prog.data.selfChecked, 0);
    assert.strictEqual(prog.data.byResult.missing, 4);
  });

  await t.test("ติ๊กเลือกหลายชิ้น: บันทึกเฉพาะที่เลือกและยังไม่ตรวจ", async () => {
    const round = await api("GET", `/inspections/${ids.round}`, { token: tok.member });
    // เลือกเฉพาะชิ้นที่ยังไม่ตรวจและสถานะเดิม "ปกติ" — บันทึก "ปกติ" แล้วไม่กระทบยอดในเทสต์รายงาน
    const pending = round.data.items.filter((i) => !i.checked && i.statusBefore === "ok").map((i) => i.assetId);
    assert.strictEqual(pending.length, 1, "งบคลังที่ปกติ 1 ชิ้นยังไม่ได้ตรวจ");
    const r = await api("POST", `/inspections/${ids.round}/bulk`, {
      token: tok.member, body: { assetIds: [...pending, ids.asset13], status: "ok" }
    });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.data.updated, 1, "ชิ้นที่ตรวจแล้ว (asset13) ไม่ถูกทับ");
    const none = await api("POST", `/inspections/${ids.round}/bulk`, { token: tok.member, body: { assetIds: [], status: "ok" } });
    assert.strictEqual(none.status, 400);
  });

  await t.test("ปิดรอบ: Admin ที่ไม่ได้เปิดรอบต้องใส่เหตุผล", async () => {
    const no = await api("PUT", `/inspections/${ids.round}/close`, { token: tok.admin2 });
    assert.strictEqual(no.status, 400);
    const short = await api("PUT", `/inspections/${ids.round}/close`, { token: tok.admin2, body: { reason: "ปิด" } });
    assert.strictEqual(short.status, 400);
    const asOther = await api("GET", `/inspections/${ids.round}`, { token: tok.admin2 });
    assert.strictEqual(asOther.data.closeNeedsReason, true);
    const asOwner = await api("GET", `/inspections/${ids.round}`, { token: tok.admin });
    assert.strictEqual(asOwner.data.closeNeedsReason, false);
    assert.strictEqual(asOwner.data.createdBy.name, "เจ้าหน้าที่พัสดุ");
    assert.strictEqual((await api("PUT", `/inspections/${ids.round}/close`, { token: tok.other })).status, 403);
  });

  await t.test("ปิดรอบ: บันทึกผลต่อไม่ได้ (409)", async () => {
    const c = await api("PUT", `/inspections/${ids.round}/close`, { token: tok.admin });
    assert.strictEqual(c.status, 200);
    const after = await api("POST", `/inspections/${ids.round}/items`, { token: tok.member, body: { assetId: ids.asset13, status: "ok" } });
    assert.strictEqual(after.status, 409);
  });

  await t.test("รายงาน: ยอดรวมไม่นับตัดโอน, งบเดิมแยกแถว, ชำรุดรวมเป็นกลุ่มเดียว", async () => {
    const s = await api("GET", "/reports/summary", { token: tok.admin });
    assert.strictEqual(s.status, 200);
    assert.strictEqual(s.data.transferred, 16);
    assert.strictEqual(s.data.total, 8);
    assert.strictEqual(s.data.byStatus.broken, 2, "57-13 จากการตรวจ + 1 ชิ้นงบคลัง");
    assert.strictEqual(s.data.byStatus.missing, 4);
    const kh = s.data.groups.find((g) => g.budget === "งบคลัง");
    assert.strictEqual(kh.active, false);
    assert.strictEqual(kh.total, 2);
    assert.strictEqual(s.data.inspection.status, "closed");

    const d = await api("GET", "/reports/detail", { token: tok.admin });
    assert.strictEqual(d.data.items.length, 24);
    assert.strictEqual(d.data.inspectionYear, 2569);
  });

  await t.test("ปิดแทนพร้อมเหตุผล: บันทึกคนปิดและเหตุผล แสดงในรายงาน", async () => {
    const r = await api("POST", "/inspections", { token: tok.admin, body: { budgetYear: 2570, committee: [{ userId: ids.member }] } });
    assert.strictEqual(r.status, 201);
    const c = await api("PUT", `/inspections/${r.data.id}/close`, { token: tok.admin2, body: { reason: "พี่เป้ลาป่วย ต้องส่งรายงานวันนี้" } });
    assert.strictEqual(c.status, 200);
    const d = await api("GET", `/inspections/${r.data.id}`, { token: tok.admin });
    assert.strictEqual(d.data.closedBy.name, "Admin สำรอง");
    assert.strictEqual(d.data.closeReason, "พี่เป้ลาป่วย ต้องส่งรายงานวันนี้");
    const s = await api("GET", "/reports/summary", { token: tok.admin });
    assert.strictEqual(s.data.inspection.closedBy, "Admin สำรอง");
    assert.strictEqual(s.data.inspection.closeReason, "พี่เป้ลาป่วย ต้องส่งรายงานวันนี้");
    const all = await api("GET", "/inspections", { token: tok.admin });
    assert.strictEqual(all.data.items.length, 2);
    const latest = all.data.items[0];
    assert.strictEqual(latest.closedByOther, true);
    assert.strictEqual(latest.closeReason, "พี่เป้ลาป่วย ต้องส่งรายงานวันนี้");
    assert.strictEqual(all.data.items[1].closedByOther, false, "รอบแรกคนเปิดเป็นคนปิดเอง");
  });

  await t.test("ถังขยะ: ลบ → กู้คืน → ลบ → ลบถาวร", async () => {
    const del = await api("DELETE", `/assets/${ids.held}`, { token: tok.admin });
    assert.strictEqual(del.status, 200);
    assert.strictEqual((await api("GET", `/assets/${ids.held}`, { token: tok.admin })).status, 404);

    const trash = await api("GET", "/assets/trash", { token: tok.admin });
    assert.deepStrictEqual(trash.data.items.map((a) => a.id), [ids.held]);

    // ลบถาวรได้เฉพาะของในถังขยะ
    assert.strictEqual((await api("DELETE", `/assets/${ids.asset13}/permanent`, { token: tok.admin })).status, 404);

    assert.strictEqual((await api("POST", `/assets/${ids.held}/restore`, { token: tok.admin })).status, 200);
    assert.strictEqual((await api("GET", `/assets/${ids.held}`, { token: tok.admin })).status, 200);

    await api("DELETE", `/assets/${ids.held}`, { token: tok.admin });
    const purge = await api("DELETE", `/assets/${ids.held}/permanent`, { token: tok.admin });
    assert.strictEqual(purge.data.deleted, 1);
    assert.strictEqual((await api("GET", "/assets/trash", { token: tok.admin })).data.items.length, 0);

    // รายงานปีที่ปิดแล้วยังมีผลตรวจของชิ้นที่ลบถาวร (เก็บสำเนาใน InspectionItem)
    const InspectionItem = require("../src/models/InspectionItem");
    assert.ok(await InspectionItem.exists({ asset: ids.held }));
  });

  await t.test("ผู้ใช้: เพิ่ม, ชื่อซ้ำ 409, ปิดบัญชีแล้ว login ไม่ได้, แก้สิทธิ์ตัวเองไม่ได้", async () => {
    const c = await api("POST", "/users", { token: tok.admin, body: { username: "newbie", name: "ผู้ใช้ใหม่", password: "Newbie123", role: "user" } });
    assert.strictEqual(c.status, 201);
    const dup = await api("POST", "/users", { token: tok.admin, body: { username: "newbie", name: "x", password: "Newbie123" } });
    assert.strictEqual(dup.status, 409);

    assert.strictEqual((await login("newbie", "Newbie123")).status, 200);
    const off = await api("PUT", `/users/${c.data.id}`, { token: tok.admin, body: { active: false } });
    assert.strictEqual(off.data.active, false);
    assert.strictEqual((await login("newbie", "Newbie123")).status, 401);

    const self = await api("PUT", `/users/${ids.admin}`, { token: tok.admin, body: { role: "user" } });
    assert.strictEqual(self.status, 400);
  });

  await t.test("รหัสชั่วคราวจาก Admin: ต้องเปลี่ยนรหัสก่อนใช้งาน แล้วได้ session ใหม่", async () => {
    const c = await api("POST", "/users", { token: tok.admin, body: { username: "temp1", name: "ผู้ใช้รหัสชั่วคราว", password: "Temp12345", role: "user" } });
    assert.strictEqual(c.status, 201);

    const l = await login("temp1", "Temp12345");
    assert.strictEqual(l.status, 200);
    assert.strictEqual(l.data.user.mustChangePassword, true);
    const blocked = await api("GET", "/assets", { token: l.token });
    assert.strictEqual(blocked.status, 403);
    assert.strictEqual(blocked.data.code, "PASSWORD_CHANGE_REQUIRED");

    const ch = await api("PUT", "/auth/password", { token: l.token, body: { currentPassword: "Temp12345", newPassword: "Mine12345" } });
    assert.strictEqual(ch.status, 200);
    assert.strictEqual(ch.data.user.mustChangePassword, false);
    const fresh = (ch.headers.getSetCookie?.() || []).find((x) => x.startsWith("token="));
    assert.ok(fresh, "ได้ token ใหม่หลังเปลี่ยนรหัส");
    const ok = await api("GET", "/assets", { token: fresh.split(";")[0].slice(6) });
    assert.strictEqual(ok.status, 200);

    // Admin ตั้งรหัสใหม่ให้ -> กลับไปต้องเปลี่ยนรหัสอีกครั้ง
    await api("PUT", `/users/${c.data.id}/password`, { token: tok.admin, body: { newPassword: "Again12345" } });
    const l2 = await login("temp1", "Again12345");
    assert.strictEqual(l2.data.user.mustChangePassword, true);
    const User = require("../src/models/User");
    assert.ok((await User.findById(c.data.id)).passwordResetAt);
  });

  await t.test("โปรไฟล์และรหัสผ่าน", async () => {
    const p = await api("PUT", "/auth/profile", { token: tok.member, body: { position: "อาจารย์", email: "ผิดรูปแบบ" } });
    assert.strictEqual(p.status, 400);
    const ok = await api("PUT", "/auth/profile", { token: tok.member, body: { position: "อาจารย์", bio: "ทดสอบ" } });
    assert.strictEqual(ok.data.user.position, "อาจารย์");

    const wrong = await api("PUT", "/auth/password", { token: tok.member, body: { currentPassword: "wrong", newPassword: "NewPass123" } });
    assert.strictEqual(wrong.status, 400);
    const ch = await api("PUT", "/auth/password", { token: tok.member, body: { currentPassword: PASS, newPassword: "NewPass123" } });
    assert.strictEqual(ch.status, 200);
    assert.strictEqual((await login("member", "NewPass123")).status, 200);
  });

  await t.test("ล็อกบัญชี: ผิด 5 ครั้งเข้าไม่ได้แม้รหัสถูก, Admin ปลดล็อกได้, มีประวัติ login", async () => {
    const c = await api("POST", "/users", { token: tok.admin, body: { username: "victim", name: "บัญชีถูกเดา", password: "Victim123", role: "user" } });
    for (let i = 0; i < 4; i++) assert.strictEqual((await login("victim", `guess${i}`)).status, 401);
    assert.strictEqual((await login("victim", "guess5")).status, 429, "ครั้งที่ 5 ล็อก");
    assert.strictEqual((await login("victim", "Victim123")).status, 429, "รหัสถูกก็ยังเข้าไม่ได้ระหว่างล็อก");

    const list = await api("GET", "/users", { token: tok.admin });
    assert.strictEqual(list.data.items.find((u) => u.id === c.data.id).locked, true);
    await api("PUT", `/users/${c.data.id}/unlock`, { token: tok.admin });
    assert.strictEqual((await login("victim", "Victim123")).status, 200);

    const logs = await api("GET", "/login-logs?username=victim", { token: tok.admin });
    const reasons = logs.data.items.map((l) => l.reason);
    assert.ok(reasons.includes("wrong_password"));
    assert.ok(reasons.includes("locked"));
    assert.ok(reasons.includes("ok"));
    assert.ok(logs.data.items.every((l) => l.ip));
    assert.strictEqual((await api("GET", "/login-logs", { token: tok.member })).status, 403);
  });

  await t.test("MFA: ตั้งค่า → login ต้องใส่รหัส 6 หลัก → รหัสสำรองใช้ได้ครั้งเดียว → Admin รีเซ็ตได้", async () => {
    const { authenticator } = require("otplib");
    await api("POST", "/users", { token: tok.admin, body: { username: "mfa1", name: "ใช้ MFA", password: "Mfa123456", role: "admin" } });
    let l = await login("mfa1", "Mfa123456");
    const ch = await api("PUT", "/auth/password", { token: l.token, body: { currentPassword: "Mfa123456", newPassword: "Mfa654321" } });
    const t1 = (ch.headers.getSetCookie?.() || []).find((x) => x.startsWith("token=")).split(";")[0].slice(6);

    const setup = await api("POST", "/auth/mfa/setup", { token: t1 });
    assert.match(setup.data.otpauthUrl, /^otpauth:\/\/totp\//);
    assert.strictEqual((await api("POST", "/auth/mfa/enable", { token: t1, body: { code: "000000" } })).status === 400 ||
      authenticator.generate(setup.data.secret) === "000000", true);
    const en = await api("POST", "/auth/mfa/enable", { token: t1, body: { code: authenticator.generate(setup.data.secret) } });
    assert.strictEqual(en.status, 200);
    assert.strictEqual(en.data.backupCodes.length, 8);

    // login: รหัสผ่านถูก -> ยังไม่ได้ session ต้องยืนยัน MFA
    l = await login("mfa1", "Mfa654321");
    assert.strictEqual(l.data.mfaRequired, true);
    assert.strictEqual(l.token, null, "ยังไม่ออก cookie session");
    assert.strictEqual((await api("GET", "/assets", { token: l.data.mfaToken })).status, 401, "mfaToken ใช้แทน session ไม่ได้");

    const bad = await api("POST", "/auth/mfa/verify", { body: { mfaToken: l.data.mfaToken, code: "12345" } });
    assert.strictEqual(bad.status, 401);
    const good = await api("POST", "/auth/mfa/verify", { body: { mfaToken: l.data.mfaToken, code: authenticator.generate(setup.data.secret) } });
    assert.strictEqual(good.status, 200);
    assert.ok((good.headers.getSetCookie?.() || []).some((x) => x.startsWith("token=")));

    // รหัสสำรอง
    const backup = en.data.backupCodes[0];
    l = await login("mfa1", "Mfa654321");
    const b1 = await api("POST", "/auth/mfa/verify", { body: { mfaToken: l.data.mfaToken, code: backup } });
    assert.strictEqual(b1.status, 200);
    assert.strictEqual(b1.data.backupCodesLeft, 7);
    l = await login("mfa1", "Mfa654321");
    assert.strictEqual((await api("POST", "/auth/mfa/verify", { body: { mfaToken: l.data.mfaToken, code: backup } })).status, 401, "ใช้ซ้ำไม่ได้");

    // Admin อีกคนรีเซ็ต MFA ให้ (ทำมือถือหาย)
    const users = await api("GET", "/users", { token: tok.admin });
    const mfaUser = users.data.items.find((u) => u.username === "mfa1");
    assert.strictEqual(mfaUser.mfaEnabled, true);
    await api("PUT", `/users/${mfaUser.id}/mfa-reset`, { token: tok.admin });
    l = await login("mfa1", "Mfa654321");
    assert.ok(l.token, "login ได้เลยโดยไม่ต้องใช้ MFA");
  });

  await t.test("สำรองข้อมูล: ได้ไฟล์ Excel ที่มีทุก sheet และไม่มีรหัสผ่าน", async () => {
    const r = await api("GET", "/backup", { token: tok.admin });
    assert.strictEqual(r.status, 200);
    const wb = XLSX.read(Buffer.from(r.data), { type: "buffer" });
    assert.deepStrictEqual(wb.SheetNames, ["ครุภัณฑ์", "ประวัติ", "ผลตรวจนับ", "งบประมาณ", "ผู้ใช้"]);
    const users = XLSX.utils.sheet_to_json(wb.Sheets["ผู้ใช้"]);
    assert.ok(users.length >= 5);
    assert.ok(users.every((u) => !("password" in u)));
  });

  await t.test("ล้างรอบทดสอบ: คืนสถานะเดิม ลบผลตรวจและประวัติการตรวจ แต่ไม่ทับที่ Admin แก้เอง", async () => {
    const { cleanInspections } = require("../src/services/cleanInspections");
    // สร้างครุภัณฑ์ปกติ 2 ชิ้นของเทสต์นี้เอง — ไม่พึ่งข้อมูลจากเทสต์ก่อนหน้า
    // (ชิ้นปกติเดิมถูกตรวจเป็นหาไม่พบ/ชำรุด หรือถูกลบถาวรในเทสต์ถังขยะไปแล้ว)
    const mine = [];
    for (let i = 1; i <= 2; i++) {
      const r = await api("POST", "/assets", { token: tok.admin, body: { code: `วทท-8พ-63-${i}/2`, name: `ทดสอบล้างรอบ ${i}`, status: "ok" } });
      assert.strictEqual(r.status, 201);
      mine.push(r.data.id);
    }
    const open = await api("POST", "/inspections", { token: tok.admin, body: { budgetYear: 2571, committee: [{ userId: ids.member }] } });
    assert.strictEqual(open.status, 201);
    const round = open.data.id;
    const d = await api("GET", `/inspections/${round}`, { token: tok.admin });
    const [a, b] = mine.map((id) => d.data.items.find((i) => i.assetId === id));
    assert.ok(a && b && a.statusBefore === "ok" && b.statusBefore === "ok", "ครุภัณฑ์ที่สร้างอยู่ในรอบและสถานะปกติ");
    const inspectCount = async (id) => (await api("GET", `/assets/${id}/history`, { token: tok.admin })).data.items.filter((x) => x.action === "inspect").length;
    const before = await inspectCount(a.assetId);
    for (const it of [a, b]) {
      const r = await api("POST", `/inspections/${round}/items`, { token: tok.member, body: { assetId: it.assetId, status: "broken" } });
      assert.strictEqual(r.status, 200);
    }
    // Admin แก้ชิ้น b เองหลังตรวจ -> ล้างรอบแล้วต้องไม่ทับค่านี้
    const upd = await api("PUT", `/assets/${b.assetId}`, { token: tok.admin, body: { status: "unneeded" } });
    assert.strictEqual(upd.status, 200);

    const [res] = await cleanInspections([round]);
    assert.strictEqual(res.restored, 1);
    assert.ok(res.history >= 2);

    const ra = await api("GET", `/assets/${a.assetId}`, { token: tok.admin });
    assert.strictEqual(ra.data.status, "ok", "คืนสถานะก่อนเปิดรอบ");
    const rb = await api("GET", `/assets/${b.assetId}`, { token: tok.admin });
    assert.strictEqual(rb.data.status, "unneeded", "ไม่ทับค่าที่ Admin แก้เอง");
    assert.strictEqual(await inspectCount(a.assetId), before, "ประวัติการตรวจของรอบนี้ถูกลบ");
    const list = await api("GET", "/inspections", { token: tok.admin });
    assert.ok(!list.data.items.some((i) => i.id === round), "รอบถูกลบแล้ว");
    const active = await api("GET", "/inspections/active", { token: tok.admin });
    assert.strictEqual(active.data, null);
  });

  await t.test("ปรับสถานะเดิม: รอจำหน่าย (disposal) ในฐานข้อมูลถูกเปลี่ยนเป็นชำรุด", async () => {
    const Asset = require("../src/models/Asset");
    const { migrateStatuses } = require("../src/services/migrateStatuses");
    const r = await api("POST", "/assets", { token: tok.admin, body: { code: "วทท-8พ-64-1/1", name: "ทดสอบสถานะเดิม" } });
    assert.strictEqual(r.status, 201);
    await Asset.collection.updateOne({ _id: new mongoose.Types.ObjectId(r.data.id) }, { $set: { status: "disposal" } });
    const out = await migrateStatuses();
    assert.strictEqual(out.disposal.assets, 1);
    const a = await api("GET", `/assets/${r.data.id}`, { token: tok.admin });
    assert.strictEqual(a.data.status, "broken");
    assert.strictEqual((await migrateStatuses()).disposal.assets, 0, "รันซ้ำได้ ไม่มีอะไรเปลี่ยน");
  });

  await t.test("ลบหลายรายการ: เลือกเอง / ทั้งหมดตามตัวกรอง (ต้องตรงจำนวน) / user ทั่วไปไม่ได้", async () => {
    const made = [];
    for (let i = 1; i <= 3; i++) {
      const r = await api("POST", "/assets", { token: tok.admin, body: { code: `วทท-8พ-69-${i}/3`, name: `ทดสอบลบหลายชิ้น ${i}` } });
      assert.strictEqual(r.status, 201);
      made.push(r.data.id);
    }
    assert.strictEqual((await api("POST", "/assets/bulk-delete", { token: tok.member, body: { ids: made } })).status, 403);
    assert.strictEqual((await api("POST", "/assets/bulk-delete", { token: tok.admin, body: { ids: [] } })).status, 400);

    const two = await api("POST", "/assets/bulk-delete", { token: tok.admin, body: { ids: [made[0], made[1], "not-an-id"] } });
    assert.strictEqual(two.data.deleted, 2);
    const trash = await api("GET", "/assets/trash", { token: tok.admin });
    assert.ok(made.slice(0, 2).every((id) => trash.data.items.some((a) => a.id === id)));
    const h = await api("GET", `/assets/${made[0]}/history`, { token: tok.admin });
    assert.ok(h.data.items.some((x) => x.action === "delete"), "มีประวัติการลบ");
    // ลบซ้ำชิ้นที่อยู่ในถังขยะแล้ว ไม่นับ
    assert.strictEqual((await api("POST", "/assets/bulk-delete", { token: tok.admin, body: { ids: [made[0]] } })).data.deleted, 0);

    // ทั้งหมดตามตัวกรอง: จำนวนไม่ตรง = 409, ตรง = ลบ
    const query = { q: "ทดสอบลบหลายชิ้น" };
    const miss = await api("POST", "/assets/bulk-delete", { token: tok.admin, body: { all: true, query, expected: 5 } });
    assert.strictEqual(miss.status, 409);
    const ok = await api("POST", "/assets/bulk-delete", { token: tok.admin, body: { all: true, query, expected: 1 } });
    assert.strictEqual(ok.data.deleted, 1);
    const left = await api("GET", "/assets?q=ทดสอบลบหลายชิ้น", { token: tok.admin });
    assert.strictEqual(left.data.total, 0);
  });

  await t.test("กรองตามปีงบจากเลขครุภัณฑ์: หน้ารายการและรายงาน", async () => {
    const r = await api("POST", "/assets", { token: tok.admin, body: { code: "วทท-8พ-61-1/1", name: "ทดสอบกรองปี", cat: "ครุภัณฑ์สำนักงาน" } });
    assert.strictEqual(r.status, 201);
    const list = await api("GET", "/assets?year=61", { token: tok.admin });
    assert.strictEqual(list.data.total, 1);
    assert.ok(list.data.years.includes(61));
    const sum = await api("GET", "/reports/summary?year=61", { token: tok.admin });
    assert.strictEqual(sum.data.total, 1);
    assert.ok(sum.data.options.years.includes(61));
    const det = await api("GET", "/reports/detail?year=61", { token: tok.admin });
    assert.strictEqual(det.data.items.length, 1);
  });
});
