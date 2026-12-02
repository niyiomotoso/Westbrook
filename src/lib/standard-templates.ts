/**
 * The standard message templates. Loaded on request from the reception page
 * (never inserted by a migration). Every title is different so the list can
 * tell them apart; the Name is typed fresh each time and is not part of them.
 */
export interface StandardTemplate {
  title: string;
  message: string;
}

export const STANDARD_TEMPLATES: StandardTemplate[] = [
  { title: "Welcome", message: "Welcome to WestBrook. We are glad you are here." },
  { title: "Welcome Back", message: "We are glad to have you with us again at WestBrook." },
  { title: "Happy Birthday", message: "Everyone at WestBrook wishes you a wonderful day." },
  { title: "Happy Anniversary", message: "Congratulations from all of us at WestBrook." },
  { title: "Congratulations", message: "Congratulations on your wedding. Enjoy your stay at WestBrook." },
  { title: "Event Welcome", message: "Please see reception for your event details." },
  { title: "Warm Welcome", message: "Please tell reception if you need anything." },
  { title: "Good Morning", message: "Breakfast is now being served." },
  { title: "Checkout Reminder", message: "Checkout is at 12 noon. Thank you for staying with us." },
  { title: "Thank You", message: "Thank you for staying with us. Safe travels." },
  { title: "Merry Christmas", message: "From all of us at WestBrook." },
  { title: "Happy New Year", message: "We wish you a good year ahead." },
  { title: "Independence Day", message: "Happy Independence Day. Enjoy the celebration with us." },
  { title: "Happy Easter", message: "We wish you a peaceful day." },
  { title: "Eid Mubarak", message: "We wish you peace and joy." },
  { title: "Valentine's Day", message: "Enjoy your evening at WestBrook." },
];

const same = (a: string, b: string) => a.trim() === b.trim();

/** Standard templates not already saved (title AND message must both match to skip). */
export function missingStandardTemplates(
  existing: { kicker: string; body: string }[],
  standards: StandardTemplate[] = STANDARD_TEMPLATES,
): StandardTemplate[] {
  return standards.filter(
    (s) => !existing.some((e) => same(e.kicker, s.title) && same(e.body, s.message)),
  );
}

/** One line of the message for the reception list, so same-looking titles can be told apart. */
export function templatePreview(body: string, max = 44): string {
  const t = body.replace(/\s+/g, " ").trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + "…";
}
