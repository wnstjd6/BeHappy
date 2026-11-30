import assert from "node:assert/strict";
import test from "node:test";
import { areaName, provinceOf } from "../src/provinces.ts";

test("데이트 동네를 시·도로 묶는다", () => {
  assert.equal(provinceOf("성수"), "서울");
  assert.equal(provinceOf("강릉"), "강원");
  assert.equal(provinceOf("서울 마포구 망원동"), "서울");
  assert.equal(provinceOf("강원특별자치도 속초시 조양동"), "강원");
  assert.equal(provinceOf("전북특별자치도 전주시 완산구 교동"), "전북");
  assert.equal(provinceOf("세종특별자치시 조치원읍"), "세종");
  assert.equal(provinceOf("충청북도 청주시 상당구"), "충북");
  assert.equal(provinceOf(""), null);
  assert.equal(areaName("서울 마포구 망원동"), "망원동");
  assert.equal(areaName("성수"), "성수");
});
