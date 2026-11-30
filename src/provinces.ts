export const provinces = [
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주",
];
// The built-in course areas outside Seoul; the other built-in names have no space.
const builtIn: Record<string, string> = {
  부산: "부산",
  인천: "인천",
  수원: "경기",
  춘천: "강원",
  강릉: "강원",
  전주: "전북",
  경주: "경북",
  제주: "제주",
};
const longNames: Record<string, string> = {
  충청북: "충북",
  충청남: "충남",
  전라북: "전북",
  전라남: "전남",
  경상북: "경북",
  경상남: "경남",
};

// A date's area is a built-in name ("성수") or a Kakao address ("서울 마포구 망원동").
export function provinceOf(area: string) {
  if (!area) return null;
  if (!area.includes(" ")) return builtIn[area] ?? "서울";
  const first = area.split(" ")[0];
  return (
    longNames[first.slice(0, 3)] ??
    provinces.find((p) => first.startsWith(p)) ??
    null
  );
}

// 시·군·구 per province (229 in total, 2024); 세종 has none, so it counts as one.
export const districtCounts: Record<string, number> = {
  서울: 25,
  부산: 16,
  대구: 9,
  인천: 10,
  광주: 5,
  대전: 5,
  울산: 5,
  세종: 1,
  경기: 31,
  강원: 18,
  충북: 11,
  충남: 15,
  전북: 14,
  전남: 22,
  경북: 22,
  경남: 18,
  제주: 2,
};
// Built-in areas that sit inside one 시·군·구; 부산, 인천, 제주 span several.
const builtInDistricts: Record<string, string> = {
  잠실: "송파구",
  성수: "성동구",
  "홍대·연남": "마포구",
  여의도: "영등포구",
  "종로·북촌": "종로구",
  "을지로·청계천": "중구",
  "용산·이태원": "용산구",
  강남: "강남구",
  "강남·코엑스": "강남구",
  "반포·서래섬": "서초구",
  "상암·마곡": "마포구",
  노들섬: "용산구",
  수원: "수원시",
  춘천: "춘천시",
  강릉: "강릉시",
  전주: "전주시",
  경주: "경주시",
};

export function districtOf(area: string) {
  if (!area.includes(" ")) return builtInDistricts[area] ?? null;
  const province = provinceOf(area);
  if (province === "세종") return "세종시";
  return area.split(" ")[1] ?? null;
}

export function areaName(area: string) {
  return area.split(" ").at(-1)!;
}
