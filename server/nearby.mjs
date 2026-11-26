// Builds a date course from real places around the couple via Kakao Local search.
const groups = {
  spot: ["AT4", "CT1"], // 관광명소, 문화시설
  food: ["FD6"], // 음식점
  cafe: ["CE7"], // 카페
};

async function search(code, lat, lng, key, fetchImpl) {
  const url =
    "https://dapi.kakao.com/v2/local/search/category.json?" +
    new URLSearchParams({
      category_group_code: code,
      x: String(lng),
      y: String(lat),
      radius: "2000",
      sort: "accuracy",
      size: "15",
    });
  const res = await fetchImpl(url, {
    headers: { Authorization: "KakaoAK " + key },
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok)
    throw Object.assign(new Error("주변 장소를 찾지 못했어요."), {
      status: 502,
    });
  return (await res.json()).documents.map((d) => ({
    name: d.place_name,
    distance: Number(d.distance),
    url: d.place_url,
  }));
}

export async function nearbyCourse(
  lat,
  lng,
  key,
  fetchImpl = fetch,
  pick = Math.random,
) {
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lng) ||
    Math.abs(lat) > 90 ||
    Math.abs(lng) > 180
  )
    throw Object.assign(new Error("위치를 확인해 주세요."), { status: 400 });
  if (!key)
    throw Object.assign(
      new Error("카카오 키가 없어서 주변 코스를 만들 수 없어요."),
      { status: 503 },
    );
  const found = {};
  for (const [kind, codes] of Object.entries(groups))
    found[kind] = (
      await Promise.all(codes.map((c) => search(c, lat, lng, key, fetchImpl)))
    ).flat();
  const choose = (list) => list[Math.floor(pick() * list.length)];
  const spot = choose(found.spot),
    food = choose(found.food),
    cafe = choose(found.cafe.filter((c) => c.name !== spot?.name));
  if (!food && !spot && !cafe)
    throw Object.assign(
      new Error("근처 2km 안에서 갈 만한 곳을 찾지 못했어요."),
      { status: 404 },
    );
  const first = spot
    ? spot.name + " 구경하기"
    : cafe
      ? cafe.name + "에서 커피"
      : food.name + "에서 밥 먹기";
  const second = [
    food && (spot || cafe) ? food.name + "에서 밥 먹고" : null,
    spot && cafe ? cafe.name + "에서 커피" : null,
  ]
    .filter(Boolean)
    .join(" ");
  return {
    first,
    second: second || "근처 골목 산책",
    places: [
      spot && { ...spot, kind: "볼거리" },
      food && { ...food, kind: "맛집" },
      cafe && { ...cafe, kind: "카페" },
    ].filter(Boolean),
  };
}

// Keyword search for the itinerary builder, nearest first when we know where.
export async function searchPlaces(query, near, key, fetchImpl = fetch) {
  const text = typeof query === "string" ? query.trim() : "";
  if (!text || text.length > 50)
    throw Object.assign(new Error("검색어를 1자에서 50자까지 넣어 주세요."), {
      status: 400,
    });
  if (!key)
    throw Object.assign(
      new Error("카카오 키가 없어서 장소를 검색할 수 없어요."),
      { status: 503 },
    );
  const params = new URLSearchParams({ query: text, size: "15" });
  if (near && Number.isFinite(near.lat) && Number.isFinite(near.lng)) {
    params.set("x", String(near.lng));
    params.set("y", String(near.lat));
  }
  const res = await fetchImpl(
    "https://dapi.kakao.com/v2/local/search/keyword.json?" + params,
    {
      headers: { Authorization: "KakaoAK " + key },
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!res.ok)
    throw Object.assign(new Error("장소를 검색하지 못했어요."), {
      status: 502,
    });
  return (await res.json()).documents.map((d) => ({
    name: d.place_name,
    kind: d.category_name.split(" > ").at(-1) || d.category_group_name,
    address: d.road_address_name || d.address_name,
    phone: d.phone || "",
    url: d.place_url,
    lat: Number(d.y),
    lng: Number(d.x),
  }));
}

// Neighbourhoods by name ("망원동", "해운대구") for picking a course area anywhere.
export async function searchRegions(query, key, fetchImpl = fetch) {
  const text = typeof query === "string" ? query.trim() : "";
  if (!text || text.length > 30)
    throw Object.assign(
      new Error("지역 이름을 1자에서 30자까지 넣어 주세요."),
      { status: 400 },
    );
  if (!key)
    throw Object.assign(
      new Error("카카오 키가 없어서 지역을 검색할 수 없어요."),
      { status: 503 },
    );
  const res = await fetchImpl(
    "https://dapi.kakao.com/v2/local/search/address.json?" +
      new URLSearchParams({ query: text, size: "10" }),
    {
      headers: { Authorization: "KakaoAK " + key },
      signal: AbortSignal.timeout(5000),
    },
  );
  if (!res.ok)
    throw Object.assign(new Error("지역을 검색하지 못했어요."), {
      status: 502,
    });
  return (await res.json()).documents.map((d) => ({
    name: d.address_name.split(" ").at(-1),
    address: d.address_name,
    lat: Number(d.y),
    lng: Number(d.x),
  }));
}
