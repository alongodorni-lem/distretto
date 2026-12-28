import { isLongEvent, loadType, sortEventsByDate } from "./archive";

export interface HomeEventCard {
  title: string;
  text: string;
  image: string;
  href: string;
  start: string;
  end: string;
  type: "evento";
}

function eventPath(href: string) {
  return href.replace(/^https:\/\/www\.distrettolaghi\.it/, "");
}

export function homeEventCards(items: Array<{ title: string; text: string; image: string; href: string }>): HomeEventCard[] {
  const events = loadType("evento");
  return sortEventsByDate(
    items.map((item) => {
      const event = events.find((entry) => entry.path === eventPath(item.href));
      return {
        ...item,
        start: event?.start || "",
        end: event?.end || "",
        type: "evento" as const,
      };
    }),
  );
}

export function splitHomeEvents(items: HomeEventCard[]) {
  return {
    short: items.filter((item) => !isLongEvent(item)),
    long: items.filter((item) => isLongEvent(item)),
  };
}

