import type { Itinerary, Stop } from "./data";

type CourseState = { course: Itinerary | null; draft?: boolean };

/** Re-read after a concurrent save and append only the proposed stop. */
export async function shareStop(
  courseId: string,
  today: string,
  stop: Stop,
  read: () => Promise<CourseState>,
  write: (path: string, body: object, method?: string) => Promise<unknown>,
) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { course, draft } = await read();
    if (!course && !draft) throw Error("이 코스가 지워졌어요.");
    if (
      course?.stops.some(
        (s) => s.suggestionId && s.suggestionId === stop.suggestionId,
      )
    )
      return "added";
    if (course?.stops.some((s) => s.place.trim() === stop.place))
      return "already";
    if (course && course.stops.length >= 10)
      throw Error("코스에는 열 곳까지 담을 수 있어요.");
    try {
      if (course) {
        await write(
          "/itineraries/" + courseId,
          {
            title: course.title,
            day: course.day,
            area: course.area,
            stops: [...course.stops, stop],
            revision: course.revision,
          },
          "PUT",
        );
      } else {
        await write("/itineraries", {
          title: "우리 데이트",
          day: today,
          area: "",
          draft: courseId,
          request: stop.suggestionId,
          stops: [stop],
        });
      }
      return "added";
    } catch (error) {
      if ((error as { status?: number })?.status !== 409 || attempt === 2)
        throw error;
    }
  }
}
