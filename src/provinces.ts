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

export function areaName(area: string) {
  return area.split(" ").at(-1)!;
}
