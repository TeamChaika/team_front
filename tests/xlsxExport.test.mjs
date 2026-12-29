import { test } from "node:test";
import assert from "node:assert/strict";
import { buildXlsxBytes } from "../src/xlsxExport.ts";

test("buildXlsxBytes produces a valid ZIP/OOXML workbook with formula escaping", () => {
  const bytes = buildXlsxBytes(
    "Продажи",
    [
      { key: "name", label: "Блюдо" },
      { key: "sum", label: "Сумма" },
    ],
    [
      { name: "Борщ", sum: "1250.5" },
      { name: "=CMD|calc", sum: 400 },
    ],
    ["sum"],
  );
  // ZIP local file header magic PK\x03\x04
  assert.equal(bytes[0], 0x50);
  assert.equal(bytes[1], 0x4b);
  assert.equal(bytes[2], 0x03);
  assert.equal(bytes[3], 0x04);
  const text = new TextDecoder().decode(bytes);
  assert.match(text, /xl\/worksheets\/sheet1\.xml/);
  assert.ok(text.includes('<cellStyle name="Normal" xfId="0" builtinId="0"/>'));
  assert.match(text, /<t>Борщ<\/t>/);
  assert.match(text, /<v>1250\.5<\/v>/);
  assert.match(text, /<t>&apos;=CMD\|calc<\/t>/);
});

test("table exports keep decimal strings numeric and document codes as text", () => {
  const bytes = buildXlsxBytes(
    "Продажи",
    ["revenue", "checks", "quantity", "cost", "document_number"].map((key) => ({ key, label: key })),
    [{ revenue: "1250.45", checks: "3", quantity: "1,5", cost: "-1.50", document_number: "000012" }],
  );
  const sheet = new TextDecoder().decode(bytes);
  assert.match(sheet, /<c r="A2" t="n"><v>1250\.45<\/v>/);
  assert.match(sheet, /<c r="B2" t="n"><v>3<\/v>/);
  assert.match(sheet, /<c r="C2" t="n"><v>1\.5<\/v>/);
  assert.match(sheet, /<c r="D2" t="n"><v>-1\.5<\/v>/);
  assert.match(sheet, /<c r="E2" t="inlineStr"><is><t>000012<\/t>/);
});
