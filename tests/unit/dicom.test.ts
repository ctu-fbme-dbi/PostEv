import { describe, expect, test } from "bun:test";
import {
  hasRequiredDicomGeometryAndSpacing,
  readDicomMetadata,
} from "@/helpers/dicom";
import { hasValidPixelSpacing, needsCalibration } from "@/helpers/pixelSpacing";

/** Builds a minimal Part 10 DICOM file in explicit VR little endian. */
function dicom(opts: {
  transferSyntax?: string;
  pixelSpacing?: string;
  imagerPixelSpacing?: string;
  rows?: number;
  columns?: number;
  bitsAllocated?: number;
  samplesPerPixel?: number;
}): Uint8Array {
  const {
    transferSyntax = "1.2.840.10008.1.2.1",
    rows = 2,
    columns = 3,
    bitsAllocated = 16,
  } = opts;
  const chunks: number[] = [];
  const u16 = (v: number) => chunks.push(v & 0xff, (v >> 8) & 0xff);
  const u32 = (v: number) => {
    u16(v & 0xffff);
    u16(v >>> 16);
  };
  const pad = (s: string, ch = " ") => (s.length % 2 ? s + ch : s);
  const el = (group: number, elem: number, vr: string, bytes: number[]) => {
    u16(group);
    u16(elem);
    chunks.push(vr.charCodeAt(0), vr.charCodeAt(1));
    if (["OB", "OW", "UN", "SQ", "UT"].includes(vr)) {
      u16(0);
      u32(bytes.length);
    } else {
      u16(bytes.length);
    }
    chunks.push(...bytes);
  };
  const str = (s: string, ch = " ") =>
    [...pad(s, ch)].map((c) => c.charCodeAt(0));
  const us = (v: number) => [v & 0xff, (v >> 8) & 0xff];

  // File meta group.
  const meta: number[] = [];
  const saved = chunks.splice(0);
  el(0x0002, 0x0010, "UI", str(transferSyntax, "\0"));
  meta.push(...chunks.splice(0));
  chunks.push(...saved);
  el(0x0002, 0x0000, "UL", [
    meta.length & 0xff,
    (meta.length >> 8) & 0xff,
    0,
    0,
  ]);
  chunks.push(...meta);

  el(0x0028, 0x0002, "US", us(opts.samplesPerPixel ?? 1));
  el(0x0028, 0x0010, "US", us(rows));
  el(0x0028, 0x0011, "US", us(columns));
  if (opts.pixelSpacing) el(0x0028, 0x0030, "DS", str(opts.pixelSpacing));
  el(0x0028, 0x0100, "US", us(bitsAllocated));
  if (opts.imagerPixelSpacing)
    el(0x0018, 0x1164, "DS", str(opts.imagerPixelSpacing));
  // Elements must be sorted; 0018 before 0028 matters to some parsers, so
  // keep the order simple by not mixing both in one test.
  el(0x7fe0, 0x0010, "OW", new Array(rows * columns * (bitsAllocated / 8)).fill(0));

  const out = new Uint8Array(128 + 4 + chunks.length);
  out.set([0x44, 0x49, 0x43, 0x4d], 128); // "DICM"
  out.set(chunks, 132);
  return out;
}

describe("readDicomMetadata", () => {
  test("reads size and calibrated PixelSpacing as row\\column mm", () => {
    const m = readDicomMetadata(dicom({ pixelSpacing: "0.2\\0.15" }));
    expect([m.rows, m.columns]).toEqual([2, 3]);
    expect(m.rowSpacingMm).toBeCloseTo(0.2);
    expect(m.columnSpacingMm).toBeCloseTo(0.15);
    expect(m.spacingSource).toBe("PixelSpacing");
    expect(hasRequiredDicomGeometryAndSpacing(m)).toBe(true);
  });

  test("falls back to ImagerPixelSpacing and says so", () => {
    const m = readDicomMetadata(dicom({ imagerPixelSpacing: "0.1\\0.1" }));
    expect(m.rowSpacingMm).toBeCloseTo(0.1);
    expect(m.spacingSource).toBe("ImagerPixelSpacing");
  });

  test("no spacing at all: geometry only, not convertible", () => {
    const m = readDicomMetadata(dicom({}));
    expect(m.rowSpacingMm).toBeNull();
    expect(m.spacingSource).toBeNull();
    expect(hasRequiredDicomGeometryAndSpacing(m)).toBe(false);
  });

  test("rejects compressed transfer syntaxes", () => {
    expect(() =>
      readDicomMetadata(dicom({ transferSyntax: "1.2.840.10008.1.2.4.50" }))
    ).toThrow(/Unsupported transfer syntax/);
  });

  test("rejects colour images", () => {
    expect(() =>
      readDicomMetadata(dicom({ pixelSpacing: "1\\1", samplesPerPixel: 3 }))
    ).toThrow(/grayscale/);
  });

  test("rejects unsupported bit depth", () => {
    expect(() =>
      readDicomMetadata(dicom({ pixelSpacing: "1\\1", bitsAllocated: 32 }))
    ).toThrow(/BitsAllocated/);
  });

  test("8-bit data is accepted", () => {
    const m = readDicomMetadata(dicom({ pixelSpacing: "1\\1", bitsAllocated: 8 }));
    expect(m.bitsAllocated).toBe(8);
  });
});

describe("pixel spacing", () => {
  test("only positive spacing on both axes counts", () => {
    expect(hasValidPixelSpacing({ row: 0.2, column: 0.15 })).toBe(true);
    expect(hasValidPixelSpacing({ row: 0, column: 0.15 })).toBe(false);
    expect(hasValidPixelSpacing({ row: -1, column: 1 })).toBe(false);
    expect(hasValidPixelSpacing({ row: null, column: 1 })).toBe(false);
    expect(hasValidPixelSpacing({ row: NaN, column: 1 })).toBe(false);
    expect(hasValidPixelSpacing(null)).toBe(false);
    expect(hasValidPixelSpacing(undefined)).toBe(false);
  });

  test("exactly the distance tools need calibration", () => {
    expect(needsCalibration("coronalBalance")).toBe(true);
    expect(needsCalibration("apicalVertebra")).toBe(true);
    expect(needsCalibration("sagittalBalance")).toBe(true);
    expect(needsCalibration("cebb")).toBe(false);
    expect(needsCalibration("pisa")).toBe(false);
  });
});
