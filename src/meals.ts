// Tags describe the featured ingredients and style of the suggested dish.
function meal(cuisine: string, name: string, tags: string) {
  return { cuisine, name, tags: tags.split(" ") };
}

const menu = [
  meal("한식", "소불고기 덮밥", "밥 고기 소고기 불고기 덮밥 따뜻한"),
  meal("일식", "냉모밀", "면 메밀 국물 차가운 밀가루"),
  meal("양식", "마르게리타 피자", "피자 빵 밀가루 치즈 유제품 토마토 느끼한 따뜻한"),
  meal("동남아식", "소고기 쌀국수", "면 국수 국물 고기 소고기 베트남 따뜻한"),
  meal("중식", "새우볶음밥", "밥 볶음밥 해산물 새우 달걀 따뜻한"),
  meal("분식", "떡볶이", "매운 떡 어묵 해산물 따뜻한"),
  meal("한식", "콩나물국밥", "밥 국물 콩나물 국밥 따뜻한"),
  meal("일식", "등심 돈가스", "고기 돼지고기 돈가스 튀김 느끼한 밀가루 따뜻한"),
  meal("양식", "닭가슴살 샐러드", "닭고기 고기 샐러드 채소 차가운"),
  meal("동남아식", "새우 팟타이", "면 새우 해산물 달걀 태국 따뜻한"),
  meal("중식", "마파두부 덮밥", "밥 덮밥 두부 고기 돼지고기 매운 따뜻한"),
  meal("분식", "채소 김밥", "밥 김밥 채소 달걀"),
  meal("한식", "닭갈비", "고기 닭고기 매운 따뜻한"),
  meal("일식", "연어 초밥", "밥 해산물 생선 연어 회 초밥 차가운"),
  meal("양식", "버섯 크림 파스타", "면 파스타 밀가루 버섯 크림 유제품 느끼한 따뜻한"),
  meal("한식", "들깨 버섯죽", "밥 죽 들깨 버섯 따뜻한"),
  meal("중식", "해물 짬뽕", "면 밀가루 매운 국물 해산물 새우 오징어 따뜻한"),
  meal("양식", "토마토 샌드위치", "빵 샌드위치 밀가루 토마토 채소 차가운"),
  meal("일식", "유부 우동", "면 우동 밀가루 국물 두부 유부 따뜻한"),
  meal("한식", "고등어구이 정식", "밥 해산물 생선 고등어 구이 따뜻한"),
  meal("분식", "비빔국수", "면 국수 밀가루 매운 차가운"),
  meal("한식", "돼지고기 김치찌개", "밥 국물 찌개 고기 돼지고기 김치 매운 따뜻한"),
];

const aliases: Record<string, string[]> = {
  매운: ["매콤", "매움", "매워", "맵게", "맵다", "맵고", "맵기"],
  느끼한: ["느끼", "기름진", "기름기", "기름진 음식"],
  튀김: ["튀긴", "튀김류"],
  해산물: ["해물", "해산물류"],
  면: ["면류", "면 요리", "면 종류"],
  밥: ["밥류", "밥 요리", "밥 종류", "쌀밥"],
  국물: ["국물류", "국물 요리", "국", "탕"],
  고기: ["육류", "육식", "고기류"],
  소고기: ["쇠고기", "소고기류"],
  돼지고기: ["돼지 고기", "돼지"],
  닭고기: ["닭", "치킨", "닭가슴살"],
  차가운: ["찬 음식", "찬 거", "시원한", "차갑", "냉요리"],
  따뜻한: ["뜨거운", "뜨끈한", "더운 음식"],
  돈가스: ["돈까스", "돈카츠", "돈가츠"],
  냉모밀: ["냉소바", "냉소바면", "메밀소바"],
  파스타: ["스파게티"],
  채소: ["야채"],
  달걀: ["계란"],
  밀가루: ["밀가루 음식"],
  일식: ["일본 음식", "일본식"],
  양식: ["서양 음식"],
  중식: ["중국 음식", "중화요리", "중국집"],
  한식: ["한국 음식", "한국식"],
  동남아식: ["동남아", "아시안"],
};

const terms = new Map<string, string>();
for (const dish of menu) {
  for (const tag of [dish.cuisine, dish.name, ...dish.tags]) {
    terms.set(tag.replace(/\s/g, ""), tag);
    for (const alias of aliases[tag] ?? []) terms.set(alias.replace(/\s/g, ""), tag);
  }
}
// Match longer names first so "돼지고기" does not also exclude all "고기".
const words = [...terms.keys()].sort((a, b) => b.length - a.length);
const vocabulary = new RegExp(words.map((word) => [...word].join("\\s*")).join("|"), "g");
const particle = /^(?:은|는|이|가|을|를|도|만|이나|이랑|랑|하고|과|와|말고|빼고|류|요리|종류)*(?:[^가-힣]|$)/;

export function mealKeywords(value: string) {
  return value.normalize("NFKC").split(/[,，、/·;\n]+/).map((s) => s.trim()).filter(Boolean);
}

export function recommendMeals(preferences: string[]) {
  const excluded = new Set<string>();
  const unrecognized = new Set<string>();
  for (const value of preferences) {
    for (const phrase of mealKeywords(value)) {
      let found = false;
      for (const match of phrase.matchAll(vocabulary)) {
        const word = match[0].replace(/\s/g, "");
        if (word.length === 1) {
          const before = phrase.slice(0, match.index);
          const after = phrase.slice(match.index + match[0].length);
          if (/[가-힣]$/.test(before) || !particle.test(after)) continue;
        }
        excluded.add(terms.get(word)!);
        found = true;
      }
      if (!found) unrecognized.add(phrase);
    }
  }
  const meals = menu.filter((dish) =>
    [dish.name, dish.cuisine, ...dish.tags].every((tag) => !excluded.has(tag)),
  );
  return { meals, unrecognized: [...unrecognized] };
}
