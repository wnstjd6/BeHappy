import type { Response } from "express";

type Viewer = { room: string; id: string; session: string };
type Stream = {
  viewer: Viewer;
  course: string;
  response: Response;
  expiry: NodeJS.Timeout;
};

// One Nest instance serves this couple. Reconnects always reload the authoritative course.
export class ItineraryLive {
  private streams = new Set<Stream>();
  private send(stream: Stream, event: string, data: unknown) {
    stream.response.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  }
  private presence(room: string, course: string) {
    const here = [...this.streams].filter(
      (s) => s.course === course && s.viewer.room === room,
    );
    const viewers = [...new Set(here.map((s) => s.viewer.id))];
    for (const stream of here) this.send(stream, "presence", viewers);
  }
  open(viewer: Viewer, course: string, response: Response) {
    response
      .status(200)
      .set({
        "Content-Type": "text/event-stream",
        "Cache-Control": "private, no-store, no-transform",
        "X-Accel-Buffering": "no",
      })
      .flushHeaders();
    const stream = {
      viewer,
      course,
      response,
      expiry: setTimeout(() => response.end(), 30000),
    };
    this.streams.add(stream);
    this.send(stream, "sync", {});
    this.presence(viewer.room, course);
    const timer = setInterval(() => {
      response.write(": keepalive\n\n");
    }, 5000);
    response.on("close", () => {
      clearInterval(timer);
      clearTimeout(stream.expiry);
      this.streams.delete(stream);
      this.presence(viewer.room, course);
    });
  }
  touch(viewer: Viewer, course: string) {
    for (const s of this.streams)
      if (
        s.viewer.room === viewer.room &&
        s.viewer.id === viewer.id &&
        s.viewer.session === viewer.session &&
        s.course === course
      )
        s.expiry.refresh();
  }
  changed(room: string, course: string) {
    for (const s of this.streams)
      if (s.viewer.room === room && s.course === course)
        this.send(s, "sync", {});
  }
  close() {
    for (const s of this.streams) s.response.end();
  }
}
