import assert from "node:assert/strict";
import test from "node:test";
import {
  areaName,
  districtCounts,
  districtOf,
  provinceOf,
} from "../src/provinces.ts";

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

test("시·군·구를 꺼내고 전국 229곳을 센다", () => {
  assert.equal(districtOf("서울 마포구 망원동"), "마포구");
  assert.equal(districtOf("경기 수원시 영통구 이의동"), "수원시");
  assert.equal(districtOf("강원특별자치도 속초시"), "속초시");
  assert.equal(districtOf("세종특별자치시 조치원읍"), "세종시");
  assert.equal(districtOf("성수"), "성동구");
  assert.equal(districtOf("부산"), null);
  assert.equal(districtOf("서울"), null);
  assert.equal(
    Object.values(districtCounts).reduce((a, b) => a + b, 0),
    229,
  );
});
