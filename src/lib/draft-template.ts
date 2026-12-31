export type Wording = { title: string; scope: string };
export type Draft = Wording & { source: "ai" | "template" };

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

/** The same wording every time, from the note alone. */
export function draftFromTemplate({ request, location }: { request: string; location: string }): Wording {
  const first = request.split("\n")[0].replace(/[.!?]+$/, "");
  const title = first.length <= 80 ? first : `${first.slice(0, 80).replace(/\s+\S*$/, "").replace(/[,;:]+$/, "")}…`;
  const scope = location ? `${sentence(request)}
${sentence(`Location: ${location}`)}` : sentence(request);
  return { title, scope };
}
