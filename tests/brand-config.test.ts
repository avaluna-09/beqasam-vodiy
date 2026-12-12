import { describe, expect, it } from "vitest";
import { brandConfig, brandContent } from "@/lib/brand/config";

describe("BEQASAM VODIY brand foundation", () => {
  it("uses the approved Emerald Heritage palette", () => {
    expect(brandConfig.palette).toEqual({
      deepEmerald: "#102C21",
      heritageGreen: "#1E4937",
      antiqueGold: "#C3A269",
      ivory: "#F7F3EA",
      warmSand: "#E9E0CE",
      ink: "#242820",
      burgundy: "#782F40",
    });
  });

  it("keeps the logo, campaign image, and product copy explicitly provisional", () => {
    expect(brandConfig.preview.active).toBe(true);
    expect(brandConfig.logo.status).toBe("placeholder");
    expect(brandConfig.heroArtwork.status).toBe("placeholder");
    expect(brandContent.ru.previewNotice).toMatch(/временные/u);
    expect(brandContent.uz.previewNotice).toMatch(/vaqtinchalik/u);
  });

  it("does not invent contact details and exposes only the supplied Instagram profile", () => {
    expect(brandConfig.contacts).toEqual({ phone: null, address: null, workingHours: null, email: null });
    expect(brandConfig.social).toEqual({
      instagram: "https://www.instagram.com/beqasam_vodiy/",
      telegram: null,
    });
  });
});
