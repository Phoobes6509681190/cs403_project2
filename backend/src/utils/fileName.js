// multer อ่านชื่อไฟล์จาก multipart เป็น latin1 — ชื่อไฟล์ภาษาไทย (UTF-8) จึงกลายเป็นตัวอักษรเพี้ยน เช่น "à¸ªà¸²..."
// แปลงกลับเป็น UTF-8 เฉพาะเมื่อดูเหมือนถูกอ่านผิด (มีแต่อักขระ 0x00-0xFF และถอดแล้วไม่มีตัวที่อ่านไม่ได้)
function fixFileName(name) {
  const s = String(name || "");
  if (!/[\u0080-ÿ]/.test(s) || /[^\u0000-ÿ]/.test(s)) return s;
  const decoded = Buffer.from(s, "latin1").toString("utf8");
  return decoded.includes("�") ? s : decoded;
}

module.exports = { fixFileName };
