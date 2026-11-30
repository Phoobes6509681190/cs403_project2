const { fixFileName } = require("../utils/fileName");
const Asset = require("../models/Asset");
const Budget = require("../models/Budget");
const AssetHistory = require("../models/AssetHistory");
const { STATUS_KEYS, statusFromLabel } = require("../constants/status");
const { parseWorkbook, FIELDS } = require("../services/import.service");
const { getBudgetMap } = require("../services/budget.service");
const { classify, rowLocationLabel, LOCATION_PARTS, key } = require("../services/importCompare");

const fail = (res, code, message) => res.status(code).json({ success: false, message });
const PREVIEW_LIMIT = 300;

function readUpload(req) {
  if (!req.file) {
    const err = new Error("กรุณาแนบไฟล์ Excel");
    err.status = 400;
    throw err;
  }
  // ชีตและการจับคู่คอลัมน์ที่ผู้ใช้เลือกในหน้า Import (ส่งมาทั้งตอน preview และตอนบันทึก)
  const sheets = parseJson(req.body?.sheets);
  return parseWorkbook(req.file.buffer, {
    sheets: Array.isArray(sheets) && sheets.length ? sheets : undefined,
    sheet: req.body?.sheet || undefined,
    mapping: parseJson(req.body?.mapping)
  });
}

const parseJson = (s) => {
  try { return s ? JSON.parse(s) : {}; } catch { return {}; }
};

// ครุภัณฑ์ทั้งหมดที่ยังไม่ถูกลบ — ใช้เทียบกับไฟล์
const loadAssets = () =>
  Asset.find({ isDeleted: false }, { assetCode: 1, name: 1, status: 1, location: 1, holderName: 1, brand: 1, model: 1, category: 1, note: 1, fundSource: 1 }).lean();

const statusResolver = (statusMapping = {}) => (r) => {
  const k = r.statusKey || statusMapping[r.statusLabel];
  return STATUS_KEYS.includes(k) ? k : null;
};

// แถวที่ขาดเลขหรือชื่อ (แต่ไม่ขาดทั้งคู่) นำเข้าแยกไว้ได้
const isSalvageable = (r) => !!(r.data.assetCode || r.data.name);
const placeholder = (r) => `${r.sheet} แถว ${r.row}`;

const brief = (a) => ({ id: String(a._id), code: a.assetCode, name: a.name, room: a.location?.label || "", status: a.status });

// POST /api/assets/import/preview — อ่านไฟล์ เทียบกับระบบ ยังไม่บันทึก
exports.preview = async (req, res) => {
  try {
    const parsed = readUpload(req);
    const [budgetMap, assets] = await Promise.all([getBudgetMap(), loadAssets()]);
    const c = classify(parsed.rows, assets, statusResolver());

    // สถานะ/งบที่ไม่รู้จัก — นับจากแถวใหม่และแถวที่มีอยู่แล้ว (ต้องรู้ค่าก่อนจะเทียบสถานะได้)
    const unknownStatuses = new Map();
    const unknownBudgets = new Map();
    let unrecognizedCodes = 0;
    const consider = [...c.fresh, ...c.same.map((x) => x.row), ...c.changed.map((x) => x.row)];
    for (const r of consider) {
      if (!r.statusKey) unknownStatuses.set(r.statusLabel, (unknownStatuses.get(r.statusLabel) || 0) + 1);
    }
    for (const r of c.fresh) {
      // แยกตัวย่อไม่ได้แต่มีแหล่งเงิน -> ใช้แหล่งเงินเป็นงบ ไม่ต้องถาม
      if (!r.codeRecognized) {
        if (!r.data.fundSource) unrecognizedCodes++;
        continue;
      }
      if (!budgetMap.has(r.budgetAbbr)) {
        const u = unknownBudgets.get(r.budgetAbbr) || { abbr: r.budgetAbbr, count: 0, example: r.data.assetCode };
        u.count++;
        unknownBudgets.set(r.budgetAbbr, u);
      }
    }

    // แถวอ้างอิงด้วย ref (ชีต!แถว) เพราะเลขแถวซ้ำกันได้เมื่อนำเข้าหลายชีต
    const sameRows = new Set(c.same.map((x) => x.row.ref));
    const changedRows = new Set(c.changed.map((x) => x.row.ref));
    const changedByRow = new Map(c.changed.map((x) => [x.row.ref, x]));
    const dupRows = new Set(c.dupInFile.map((r) => r.ref));

    res.json({
      success: true,
      sheets: parsed.sheets,
      sheet: parsed.sheet,
      selectedSheets: parsed.selectedSheets,
      sheetInfo: parsed.sheetInfo,
      mapping: parsed.mapping,
      fields: FIELDS.map(({ key, label, required }) => ({ key, label, required: !!required })),
      headerRow: parsed.headerRow,
      headers: parsed.headers,
      unknownColumns: parsed.unknownColumns,
      totalRows: parsed.rows.length,
      newRows: c.fresh.length,
      readyRows: c.fresh.length, // จำนวนที่จะ "เพิ่มใหม่"
      sameRows: c.same.length,
      duplicates: c.same.length + c.changed.length, // คงไว้ให้หน้าเว็บเดิมใช้ได้
      dupInFile: c.dupInFile.map((r) => ({ row: r.row, sheet: r.sheet, reason: "ซ้ำกับแถวก่อนหน้าในไฟล์/ชีตอื่น (เลขและชื่อเดียวกัน)" })),
      unrecognizedCodes,
      // แถวข้อมูลไม่ครบ: ถ้ามีเลขหรือชื่ออย่างใดอย่างหนึ่ง จะนำเข้าแยกไว้ (สถานะ "ข้อมูลบางส่วนผิด") ให้เติมทีหลัง
      errors: c.invalid.map((r) => ({ row: r.row, sheet: r.sheet, reason: r.errors.join(", "), incomplete: isSalvageable(r) })),
      incompleteRows: c.invalid.filter(isSalvageable).length,
      unknownStatuses: [...unknownStatuses].map(([label, count]) => ({ label, count })),
      unknownBudgets: [...unknownBudgets.values()],
      budgets: [...new Set(budgetMap.values())],
      statuses: STATUS_KEYS,
      // ต่างจากในระบบ — Admin เลือกรายฟิลด์ว่าจะใช้ค่าจากไฟล์หรือคงค่าเดิม
      changed: c.changed.slice(0, PREVIEW_LIMIT).map((x) => ({
        row: x.row.row, sheet: x.row.sheet, assetId: String(x.asset._id), code: x.asset.assetCode, name: x.asset.name, diffs: x.diffs
      })),
      changedTotal: c.changed.length,
      // ในระบบแต่ไม่อยู่ในไฟล์ — แจ้งให้ตรวจสอบ ไม่เปลี่ยนอะไรอัตโนมัติ
      missing: c.missing.slice(0, PREVIEW_LIMIT).map(brief),
      missingTotal: c.missing.length,
      // ทุกแถวของไฟล์ (สูงสุด 500) พร้อมผลเทียบ — หน้าเว็บแสดงเป็นตารางคอลัมน์เดียวกับไฟล์
      rows: parsed.rows.slice(0, 500).map((r) => {
        const ch = changedByRow.get(r.ref);
        const kind = r.errors.length ? "invalid" : dupRows.has(r.ref) ? "dup" : ch ? "changed" : sameRows.has(r.ref) ? "same" : "new";
        return {
          row: r.row,
          sheet: r.sheet,
          kind,
          building: r.data.location?.building || "",
          floor: r.data.location?.floor || "",
          room: r.data.location?.room || "",
          locationLabel: rowLocationLabel(r.data.location),
          statusLabel: r.statusLabel,
          statusKey: r.statusKey,
          code: r.data.assetCode,
          name: r.data.name,
          brand: r.data.brand || "",
          holderName: r.data.holderName || "",
          // ช่องที่ต่างจากในระบบ: { field: "ค่าเดิมในระบบ" }
          was: ch ? Object.fromEntries(ch.diffs.map((d) => [d.field, d.currentLabel || "—"])) : {},
          errors: r.errors
        };
      }),
      sample: parsed.rows.slice(0, 20).map((r) => ({
        row: r.row,
        ...r.data,
        statusLabel: r.statusLabel,
        statusKey: r.statusKey,
        budgetAbbr: r.budgetAbbr,
        budget: r.budgetAbbr ? budgetMap.get(r.budgetAbbr) || null : null,
        duplicate: sameRows.has(r.ref) || changedRows.has(r.ref),
        changed: changedRows.has(r.ref),
        errors: r.errors
      }))
    });
  } catch (error) {
    // หาหัวตารางไม่เจอ: ส่งรายชื่อชีตกลับไปให้ผู้ใช้เลือกชีตอื่นได้
    res.status(error.status || 500).json({ success: false, message: error.message, sheets: error.sheets });
  }
};

// POST /api/assets/import — บันทึกจริง
// body (multipart): file, statusMapping {"ป้ายเดิม": key}, budgetMapping {"ตัวย่อ": "ชื่องบ"},
//   updates {"<assetId>": ["status","location",...]} = ฟิลด์ที่ Admin เลือกใช้ค่าจากไฟล์
exports.commit = async (req, res) => {
  try {
    const parsed = readUpload(req);
    const statusMapping = parseJson(req.body.statusMapping);
    const budgetMapping = parseJson(req.body.budgetMapping);
    // ค่าเริ่มต้น: ใช้ค่าจากไฟล์ทุกช่อง (ข้อมูลในระบบตรงกับไฟล์) — ค่าเดิมถูกเก็บในประวัติ
    // ส่ง updates {"<assetId>": ["status", ...]} มาเพื่อเลือกเฉพาะบางช่องได้ (ไม่บังคับ)
    const updates = req.body.updates ? parseJson(req.body.updates) : null;

    // บันทึกตัวย่องบใหม่ที่ Admin เลือก (งบที่เพิ่มตอน Import ถือเป็นงบในอดีต)
    for (const [abbr, name] of Object.entries(budgetMapping)) {
      if (abbr && name && String(name).trim()) {
        await Budget.updateOne({ abbr }, { $setOnInsert: { abbr, name: String(name).trim(), active: false } }, { upsert: true });
      }
    }
    const [budgetMap, assets] = await Promise.all([getBudgetMap(), loadAssets()]);
    const resolve = statusResolver(statusMapping);
    const c = classify(parsed.rows, assets, resolve);
    const who = { changedBy: req.user?.userId, changedByName: req.user?.name || req.user?.username };

    const failedRows = [];
    const skippedRows = c.dupInFile.map((r) => ({ row: r.row, sheet: r.sheet, reason: "ซ้ำกับแถวก่อนหน้าในไฟล์/ชีตอื่น" }));

    // 1) เพิ่มรายการใหม่
    const docs = [];
    for (const r of c.fresh) {
      const status = resolve(r);
      if (!status) {
        failedRows.push({ row: r.row, sheet: r.sheet, reason: `ไม่รู้จักสถานะ "${r.statusLabel}"` });
        continue;
      }
      docs.push({
        ...r.data,
        status,
        // งบหลักจากตัวย่อในเลขครุภัณฑ์ (แยกงบพิเศษ/งบกองทุนได้) ถ้าแยกไม่ได้จึงใช้แหล่งเงิน
        budget: (r.budgetAbbr && budgetMap.get(r.budgetAbbr)) || r.data.fundSource || "ไม่ระบุ",
        legacy: { ...r.raw, _row: r.row, _sheet: r.sheet, _file: fixFileName(req.file.originalname), _importedAt: new Date() }
      });
    }
    let inserted = [];
    if (docs.length) {
      try {
        inserted = await Asset.insertMany(docs, { ordered: false });
      } catch (e) {
        inserted = e.insertedDocs || [];
        for (const we of e.writeErrors || []) {
          failedRows.push({ row: docs[we.index]?.legacy?._row, sheet: docs[we.index]?.legacy?._sheet, reason: we.errmsg || "บันทึกไม่สำเร็จ" });
        }
      }
    }
    if (inserted.length) {
      await AssetHistory.insertMany(inserted.map((a) => ({ asset: a._id, action: "import", ...who })));
    }

    // 1b) แถวข้อมูลไม่ครบ (ไม่มีเลขหรือไม่มีชื่อ) — ไม่ทิ้ง แต่นำเข้าแยกไว้เป็นสถานะ "ข้อมูลบางส่วนผิด"
    //     (ไม่นับในยอด ไม่เข้ารอบตรวจ ไม่ออกในรายงานที่พิมพ์) ให้ผู้นำเข้าเปิดไปเติมข้อมูลแล้วเปลี่ยนสถานะเอง
    //     ใส่เลข/ชื่อชั่วคราวที่บอกชีตและแถว — นำเข้าไฟล์เดิมซ้ำจะไม่สร้างซ้ำ (เทียบเลข+ชื่อชั่วคราวเดิม)
    const known = new Set(assets.map((a) => key(a.assetCode, a.name)));
    const incompleteDocs = [];
    for (const r of c.invalid) {
      if (!isSalvageable(r)) {
        failedRows.push({ row: r.row, sheet: r.sheet, reason: "ไม่มีทั้งเลขครุภัณฑ์และชื่อสินทรัพย์" });
        continue;
      }
      const assetCode = r.data.assetCode || `ไม่มีเลข (${placeholder(r)})`;
      const name = r.data.name || `ไม่มีชื่อ (${placeholder(r)})`;
      if (known.has(key(assetCode, name))) {
        skippedRows.push({ row: r.row, sheet: r.sheet, reason: "ข้อมูลไม่ครบ — นำเข้าแยกไว้แล้วจากครั้งก่อน" });
        continue;
      }
      known.add(key(assetCode, name));
      const why = `ข้อมูลไม่ครบจากไฟล์: ${r.errors.join(", ")} (สภาพในไฟล์ "${r.statusLabel || "-"}") — เติมข้อมูลแล้วเปลี่ยนสถานะ`;
      incompleteDocs.push({
        ...r.data,
        assetCode,
        name,
        status: "dataerror",
        note: [r.data.note, why].filter(Boolean).join(" / "),
        budget: (r.budgetAbbr && budgetMap.get(r.budgetAbbr)) || r.data.fundSource || "ไม่ระบุ",
        legacy: { ...r.raw, _row: r.row, _sheet: r.sheet, _file: fixFileName(req.file.originalname), _importedAt: new Date() }
      });
    }
    let incompleteInserted = [];
    if (incompleteDocs.length) {
      try {
        incompleteInserted = await Asset.insertMany(incompleteDocs, { ordered: false });
      } catch (e) {
        incompleteInserted = e.insertedDocs || [];
        for (const we of e.writeErrors || []) {
          failedRows.push({ row: incompleteDocs[we.index]?.legacy?._row, sheet: incompleteDocs[we.index]?.legacy?._sheet, reason: we.errmsg || "บันทึกไม่สำเร็จ" });
        }
      }
      await AssetHistory.insertMany(incompleteInserted.map((a) => ({ asset: a._id, action: "import", ...who })));
    }
    const incompleteRows = incompleteInserted.map((a) => ({
      row: a.legacy?._row, sheet: a.legacy?._sheet, id: String(a._id), reason: a.note?.split(" / ").pop() || "ข้อมูลไม่ครบ"
    }));

    // 2) อัปเดตรายการที่ต่างกัน เฉพาะฟิลด์ที่ Admin เลือก — ค่าเดิมถูกเก็บในประวัติ (ก่อน → หลัง)
    let updatedCount = 0;
    for (const x of c.changed) {
      const chosen = updates ? new Set(updates[String(x.asset._id)] || []) : null;
      const apply = chosen ? x.diffs.filter((d) => chosen.has(d.field)) : x.diffs;
      if (!apply.length) {
        skippedRows.push({ row: x.row.row, sheet: x.row.sheet, reason: "คงค่าในระบบ (ไม่ได้เลือกใช้ค่าจากไฟล์)" });
        continue;
      }
      const asset = await Asset.findById(x.asset._id);
      if (!asset || asset.isDeleted) continue;
      for (const d of apply) {
        // ช่องสถานที่ใดช่องหนึ่งต่าง -> ใช้สถานที่ทั้งชุดจากไฟล์ให้ตรงกันทุกช่อง
        if (d.field === "location" || LOCATION_PARTS.includes(d.field)) {
          const loc = x.row.data.location || {};
          asset.location = {
            building: loc.building || asset.location?.building,
            floor: loc.floor || asset.location?.floor,
            room: loc.room || asset.location?.room,
            label: rowLocationLabel(loc) || asset.location?.label
          };
        } else asset[d.field] = d.incoming;
      }
      // เก็บค่าดิบจากไฟล์ล่าสุดไว้ด้วย (คอลัมน์อื่นที่ไม่ได้จับคู่ก็ยังดูได้ในหน้ารายละเอียด)
      asset.legacy = { ...x.row.raw, _row: x.row.row, _sheet: x.row.sheet, _file: fixFileName(req.file.originalname), _importedAt: new Date() };
      await asset.save();
      await AssetHistory.create({
        asset: asset._id,
        action: "import",
        changes: apply.map((d) => ({
          field: d.field,
          oldValue: d.current,
          newValue: d.incoming
        })),
        ...who
      });
      updatedCount++;
    }

    res.json({
      success: true,
      successCount: inserted.length,
      updatedCount,
      sameCount: c.same.length,
      skippedCount: skippedRows.length,
      skippedRows,
      incompleteCount: incompleteInserted.length,
      incompleteRows,
      failedRows
    });
  } catch (error) {
    fail(res, error.status || 500, error.message);
  }
};

// GET /api/assets/import/template — ดาวน์โหลดไฟล์ Template
exports.template = (req, res) => {
  const XLSX = require("xlsx");
  // หัวตารางอย่างเดียว ไม่มีข้อมูลตัวอย่าง (กันแถวตัวอย่างถูกนำเข้าโดยไม่ตั้งใจ)
  const headers = ["ตึก/อาคาร", "ชั้น", "ห้อง", "สถานที่ใช้งาน", "สภาพ", "รหัสสินทรัพย์อ้างอิง", "ชื่อสินทรัพย์",
    "ยี่ห้อ", "รุ่น", "ประเภท", "ผู้ถือครอง", "แหล่งเงิน", "ราคา"];
  const ws = XLSX.utils.aoa_to_sheet([headers]);
  ws["!cols"] = headers.map((h) => ({ wch: Math.max(10, h.length + 4) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "ครุภัณฑ์");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", "attachment; filename*=UTF-8''aimslog-template.xlsx");
  res.send(buf);
};
