import { describe, expect, it } from "vitest";
import { fileStory } from "../../../apps/sikhe/src/lib/desks";

const file = (headline: string, { kicker = "Community", text = "", places = [] as string[] } = {}) => {
  const f = fileStory({ headline, kicker, text, places });
  return f && `${f.page}/${f.filter}`;
};

describe("filing stories for the Punjab and Diaspora pages", () => {
  it("trusts the headline over a place tag that says where someone was born", () => {
    expect(file("Norwich Mayor Asks Nuclear Regulator to Review Turban Removal at Millstone Plant", { text: "a tour in Waterford, Connecticut", places: ["Punjab"] })).toBe("diaspora/us");
  });
  it("files nothing under Punjab by default", () => {
    expect(file("Police officer accused of turban remark at airport")).toBeNull();
    expect(file("Sikh Gas Station Worker, 64, Critically Injured in Dallas Assault")).toBe("diaspora/us");
  });
  it("tells places with similar names apart", () => {
    expect(file("Woolgoolga's Sikhs Mark 130 Years on the New South Wales Coast")).toBe("diaspora/anz");
    expect(file("Gurdwara Reopens in Pakistan's Punjab After Nearly Eight Decades")).toBe("diaspora/asia");
    expect(file("Sikh Federation asks us to write", { text: "Britain" })).toBe("diaspora/uk");
  });
  it("keeps the rest of India apart from Punjab, and shared stories with Punjab", () => {
    expect(file("Haryana Sikh Gurdwara committee remains divided")).toBe("punjab/india");
    expect(file("Gujarat Deputy CM Apologises at Akal Takht Over Gurdwara Demolition")).toBe("punjab/institutions");
  });
  it("sorts Punjab stories by subject", () => {
    expect(file("SKM to protest outside Sangrur residence over sugarcane price")).toBe("punjab/agriculture");
    expect(file("Three Akali factions near alliance ahead of Punjab polls")).toBe("punjab/politics");
    expect(file("Harjinder Singh Dhami re-elected SGPC president")).toBe("punjab/institutions");
    expect(file("Man Shot Dead at Home in Amritsar", { kicker: "Rights" })).toBe("punjab/society");
  });
});
