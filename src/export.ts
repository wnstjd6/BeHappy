import { Platform, Share } from "react-native";
import { File, Paths } from "expo-file-system";
import { memberName, type Space } from "./data";

// shortcut: photos go out as captions and dates only; add image files when backups need them.
export function exportRecords(data: Space) {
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
  const file = new File(Paths.cache, `BeHappy-${data.today}.json`);
  file.write(text);
  return Share.share({ url: file.uri });
}
