# DAWQLY Marketplace Foundation

Build the first working foundation of a commercial multi-restaurant marketplace named DAWQLY (ذوقلي). This is a serious product, not a generic landing-page template.

IMPORTANT SCOPE FOR THIS FIRST BUILD:

- Create Phase 0 foundation and Phase 1 customer-facing visual prototype only.
- Do not connect, create, migrate, or modify any external database yet.
- Do not request or invent API keys, phone numbers, payment credentials, or provider credentials.
- Do not claim real ordering, live availability, payments, AI calls, or delivery tracking are working. Use clearly identified demo/sample data only.
- Do not publish/deploy to production yet.
- First present a concise architecture summary and then implement the visual foundation and responsive marketplace homepage in this same project. Stop before building operational backend features.

PRODUCT:
DAWQLY / ذوقلي is a multi-restaurant marketplace launching in Gaza, Palestine, designed for later expansion across Arab markets. Customers can browse without registration, discover restaurants, explore menus, customize meals and ingredients, choose delivery or dine-in, place orders, track orders, and communicate with restaurants. Each restaurant manages its own delivery. Later capabilities include restaurant dashboards, a platform admin dashboard, and an AI call center for phone + WhatsApp (only after provider eligibility and credentials are configured).

BRAND:

- Product name: DAWQLY
- Arabic name: ذوقلي
- Tagline: “Discover. Customize. Order.”
- Arabic tagline: “اكتشف المطاعم، خصّص وجبتك، واطلب بطريقتك.”
- Primary palette: Deep Forest Green #183A32; Warm Ivory #F5F1E8; Soft Amber #D69B55; Charcoal #242424; White #FFFFFF; Muted Gray #858585.
- Arabic font: IBM Plex Sans Arabic (or closest supported); English: Inter.
- Arabic RTL default, English LTR. Language switch must visibly work for the homepage UI; do not create broken mixed-direction layouts.
- Professional, premium, editorial food-commerce identity. Use a custom typographic/abstract logo mark; no generic AI brain/robot icon, no emoji as primary icons, no excessive gradients/glassmorphism, no fake testimonials or fake statistics, no fabricated ratings or claims. Use tasteful food imagery or neutral placeholders if images unavailable.
- Strong mobile-first layout, clear hierarchy, accessible contrast, restrained motion, fast loading, generous whitespace, crisp typography, consistent spacing and reusable components.

FIRST SCREEN / HOMEPAGE:

1. Header: DAWQLY logo, navigation, language toggle (AR/EN), location selector initially set to Gaza (editable), account entry as a non-functional demo link clearly marked.
2. Hero: concise Arabic-first value proposition, search input for restaurants/dishes (visual only), primary CTA “استكشف المطاعم”, secondary CTA “كيف يعمل ذوقلي؟”.
3. Category chips/cards: burgers, pizza, grills, sweets, coffee, healthy food. These are demo categories.
4. Featured restaurants section with 4-6 clearly marked sample restaurants. Do not imply they are real businesses; use fictional sample names and demo data. Restaurant cards should show category, sample prep time as illustrative only, and a “عرض القائمة” action.
5. “كيف يعمل ذوقلي؟” 3-step explainer: discover, customize, order.
6. Customer benefits: customization, restaurant-direct delivery, clear menu and pricing (future functionality; avoid implying live).
7. Restaurant partner CTA section.
8. Footer with links and contact placeholders; no invented phone, email, address, or social links.

ROUTES / PAGE SHELL:

- / (homepage)
- /restaurants (demo listing page)
- /restaurants/[slug] (demo restaurant detail/menu page with sample products)
- /how-it-works
  Create only enough page structure and sample interactions to make navigation demonstrable. Do not implement checkout or real orders yet.

PHASE 0 ARCHITECTURE DELIVERABLE:
Before implementing, provide a concise architecture note in the project explaining:

- chosen frontend/runtime stack actually supported by this Lovable project,
- component and route structure,
- proposed future backend integration with Supabase (but do not connect it yet),
- multi-tenant data ownership and RLS principles,
- integration boundaries for future phone/WhatsApp AI call center,
- phased roadmap and acceptance test plan,
- list of decisions that need approval before backend implementation.
  Do not claim Next.js if the project runtime is not Next.js. Prefer the simplest stack natively supported by Lovable and keep code modular and exportable.

QUALITY GATES:

- Inspect the rendered homepage at desktop and mobile widths.
- Ensure RTL layout is correct, navigation works, no overflow, no broken images, and all visible buttons have a meaningful demo action or are clearly disabled/labeled as demo.
- Use reusable components and centralized design tokens.
- No lorem ipsum.
- No fake business claims.
- Summarize files created, working routes, demo-only limitations, and the exact next step.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e6116644-13af-4e1a-80f0-eaca73b3ecb3).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
