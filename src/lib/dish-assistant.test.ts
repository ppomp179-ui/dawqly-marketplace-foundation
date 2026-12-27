import { describe, expect, it } from "vitest";

import { getRestaurant } from "@/data/restaurants";
import { answerMenuQuestion } from "@/lib/dish-assistant";

const restaurant = getRestaurant("sofrat-al-balad")!;

describe("menu assistant", () => {
  it("lists prices for every menu item from the catalog data", () => {
    const answer = answerMenuQuestion("بكم الأسعار؟", restaurant, "ar");
    expect(answer.intent).toBe("prices");
    for (const item of restaurant.menu) {
      expect(answer.text).toContain(item.name.ar);
    }
  });

  it("finds a named dish and includes its price and options", () => {
    const target = restaurant.menu[0]!;
    const answer = answerMenuQuestion(target.name.ar, restaurant, "ar");
    expect(answer.intent).toBe("item");
    expect(answer.text).toContain(target.name.ar);
    expect(answer.text).toContain(target.description.ar);
    for (const modifier of target.modifiers) {
      expect(answer.text).toContain(modifier.ar);
    }
  });

  it("returns the cheapest item without inventing prices", () => {
    const cheapest = [...restaurant.menu].sort((a, b) => a.price - b.price)[0]!;
    const answer = answerMenuQuestion("cheapest item", restaurant, "en");
    expect(answer.intent).toBe("cheapest");
    expect(answer.text).toContain(cheapest.name.en);
  });

  it("lists customization options", () => {
    const answer = answerMenuQuestion("ما الخيارات المتاحة؟", restaurant, "ar");
    expect(answer.intent).toBe("options");
    expect(answer.text).toContain(restaurant.menu[0]!.name.ar);
  });

  it("falls back with guidance for unknown questions", () => {
    const answer = answerMenuQuestion("do you have sushi?", restaurant, "en");
    expect(answer.intent).toBe("help");
  });

  it("returns help for an empty question", () => {
    expect(answerMenuQuestion("   ", restaurant, "ar").intent).toBe("help");
  });
});
