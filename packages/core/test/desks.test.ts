import { describe, expect, it } from "vitest";
import { deskOf, diasporaRegionOf, punjabTopicOf } from "../src/news/desks.js";

describe("which page a story belongs on", () => {
  it.each([
    ["Panthic Unity Efforts Multiply Ahead of Punjab 2027 Polls, Exposing Akali Rifts", "punjab"],
    ["Punjab Assembly Demands Gujarat Chief Minister's Dismissal Over Visnagar Gurdwara Demolition", "punjab"],
    ["Akal Takht Annuls Australian Gurdwara Poll", "punjab"],
    ["Sikh Representatives Present Kirpan to Delhi Chief Minister Rekha Gupta", "india"],
    ["Priyanka Gandhi Calls 1984 Anti-Sikh Violence Wrong at Wayanad Literature Festival", "india"],
    ["Ninth Circuit Upholds Asylum Denial for Sikh Mann Party Member From Haryana", "diaspora"],
    ["Gurdwara Khara Sahib Reopens in Pakistan's Punjab After Nearly Eight Decades", "diaspora"],
    ["As Modi Lands in Canada, Sikhs Answer with a Vision of Their Own", "diaspora"],
  ])("reads the headline: %s", (headline, desk) => expect(deskOf({ headline })).toBe(desk));

  it("reads the reporting when the headline names no place", () => {
    expect(deskOf({ headline: "Network of Sikh Organisations Urges Government to Scrap Bill", body: "The body wrote to ministers in Westminster. British Sikhs…" })).toBe("diaspora");
    expect(deskOf({ headline: "Border village students clear Agniveer tests", body: "Five students from Punjab border villages…", places: ["Punjab"] })).toBe("punjab");
  });

  it("puts a story that names no place it knows on neither page", () => {
    expect(deskOf({ headline: "Sikh volunteers buy presents for hospice children", body: "Volunteers join us to choose gifts.", places: [null] })).toBeNull();
  });
});

describe("where a diaspora story happened", () => {
  it.each([
    ["London Court Dismisses Charges Against Sikh Activist", "uk"],
    ["Woolgoolga's Sikhs Mark 130 Years on the New South Wales Coast", "anz"],
    ["Community raises $363,000 for British Columbia hospital", "canada"],
    ["US asylum claim by Sikh denied", "us"],
    ["U.S. House Resolution Honors Bhai Jaswant Singh Khalra", "us"],
    ["Sikhs in South Africa mark Prakash Utsav", "world"],
  ])("%s", (headline, region) => expect(diasporaRegionOf({ headline, places: ["Canada"] })).toBe(region));

  it("is null for the word 'us'", () => expect(diasporaRegionOf({ headline: "Join us for langar" })).toBeNull());
});

describe("what a Punjab story is about", () => {
  it.each([
    ["Punjab", "SKM to protest outside Sangrur residence over sugarcane price", "agriculture"],
    ["Heritage", "Akal Takht annuls Geelong gurdwara poll", "institutions"],
    ["Punjab", "Three Akali factions near alliance ahead of Punjab polls", "politics"],
    ["Justice", "Police arrest two with grenades and pistols", "justice"],
    ["Heritage", "Nikkian Krumblan, a Punjabi Children's Magazine, Completes 31 Years", "culture"],
  ])("%s: %s", (kicker, headline, topic) => expect(punjabTopicOf(kicker, headline)).toBe(topic));
});
