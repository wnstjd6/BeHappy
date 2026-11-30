import { Platform, Share } from "react-native";
import { Directory, File, Paths } from "expo-file-system";
import { memberName, type Space } from "./data";

// shortcut: photos go out as captions and dates only; add image files when backups need them.
const exportsDir = () => new Directory(Paths.cache, "behappy-exports");
export function clearStaleExports() {
  if (Platform.OS !== "ios") return;
  for (const file of Paths.cache.list()) {
    if (
      file instanceof File &&
      /^BeHappy-\d{4}-\d{2}-\d{2}\.json$/.test(file.name)
    )
      file.delete();
  }
  const dir = exportsDir();
  if (dir.exists) {
    for (const file of dir.list())
      if (file instanceof File && !activeExports.has(file.uri)) file.delete();
  }
}
const activeExports = new Set<string>();
export async function exportRecords(data: Space) {
  const { title, since, letters, questions, dates, reviews, expressions } =
    data;
  const text = JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      title,
      since,
      letters,
      questions,
      dates,
      reviews,
      foods: data.foods,
      itineraries: data.itineraries,
      plans: data.plans,
      quiz: data.quiz,
      expressions,
      wishes: data.wishes,
      marks: data.marks,
      photos: data.photos,
    },
    (key, value) =>
      key === "author" && typeof value === "string"
        ? memberName(data, value)
        : value,
    2,
  );
  if (Platform.OS !== "ios") return Share.share({ message: text });
  const dir = exportsDir();
  dir.create({ idempotent: true, intermediates: true });
  const file = new File(
    dir,
    `BeHappy-${data.today}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`,
  );
  activeExports.add(file.uri);
  try {
    file.write(text);
    return await Share.share({ url: file.uri });
  } finally {
    activeExports.delete(file.uri);
    if (file.exists) file.delete();
  }
}
