import { describe, expect, it } from "vitest";
import { balanced, FRAMING, sikhWording, STYLE_GUIDE, styleProblems, WORDING } from "../src";

describe("the style guide", () => {
  it("is part of what every writing step reads", () => expect(FRAMING).toContain(STYLE_GUIDE));

  it("finds the words it rules out, but never in a quotation or an official name", () => {
    expect(styleProblems("He asked how many members are baptised.")).toHaveLength(1);
    expect(styleProblems("Families of the 1984 anti-Sikh riots marched.")[0]).toContain(WORDING.nov1984);
    expect(styleProblems("He is charged with rioting and murder.")).toEqual([]);
    expect(styleProblems("A page of the scripture was torn.")).toHaveLength(1);
    expect(styleProblems(`She called "the 1984 anti-Sikh riots" shameful, and spoke of "baptised Sikhs".`)).toEqual([]);
    expect(styleProblems("They prayed at the Golden Temple.")).toHaveLength(1);
    expect(styleProblems(`"I went to the Golden Temple," she said. Darbar Sahib was full.`)).toEqual([]);
    expect(styleProblems("His dastaar (turban) was knocked off.")).toEqual([]);
    expect(styleProblems("His turban was knocked off.")).toHaveLength(1);
    expect(styleProblems("Gobind Singh spoke.")).toHaveLength(1);
    expect(styleProblems("Guru Gobind Singh Ji spoke. Guru Nanak Dev University opened. Gobind Singh Sidhu won.")).toEqual([]);
  });

  it("puts Wikipedia's labels in Sikhe's words", () => {
    expect(sikhWording("Primary scripture of Sikhism")).toBe("The living Guru of the Sikhs");
    expect(sikhWording("Secondary scripture of Sikhism")).toBe("Granth of writings attributed to Guru Gobind Singh Ji");
    expect(sikhWording("Founder and first guru of Sikhism (1469–1539)")).toBe("Founder and first guru of Sikhi (1469–1539)");
    expect(sikhWording("Indian Sikh martyr (died 1675)")).toBe("Indian Sikh shaheed (died 1675)");
    expect(sikhWording("Mughal officials wore turbans.")).toBe("Mughal officials wore turbans.");
    expect(sikhWording("1984 anti-Sikh riots")).toBe("1984 Sikh Genocide");
    expect(sikhWording("The 1984 anti-Sikh riots began. A 1984 anti-Sikh riots case followed.")).toBe("The 1984 Sikh Genocide began. A 1984 Sikh Genocide case followed.");
    expect(sikhWording(`The report is titled "1984 anti-Sikh riots".`)).toBe(`The report is titled "1984 anti-Sikh riots".`);
    expect(sikhWording("Victims of the 1984 anti-Sikh riots")).toBe(`Victims of ${WORDING.nov1984}`);
    expect(sikhWording("Golden Temple")).toBe("Harmandir Sahib");
    expect(sikhWording("Pilgrims at the Golden Temple in Amritsar")).toBe("Pilgrims at Harmandir Sahib in Amritsar");
    expect(sikhWording("The Golden Temple Mail runs from Mumbai")).toBe("The Golden Temple Mail runs from Mumbai");
    expect(sikhWording("He was baptised in 1699, among baptized Sikhs.")).toBe("He took Amrit in 1699, among Amritdhari Sikhs.");
    expect(sikhWording(`He said "I was baptised".`)).toBe(`He said "I was baptised".`);
  });

  it("drops a bracket with no partner", () => {
    expect(balanced("Sikh takht in Patna, Bihar, India)")).toBe("Sikh takht in Patna, Bihar, India");
    expect(balanced("Sikh Guru (1469–1539)")).toBe("Sikh Guru (1469–1539)");
    expect(balanced("Battle (1704")).toBe("Battle 1704");
  });
});
