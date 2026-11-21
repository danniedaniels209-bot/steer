# STEER prototype image sources

Generated 18 November 2026 by Codex using the built-in `image_gen` workflow required by the `imagegen` skill. The built-in workflow does not use the user's NVIDIA, OpenRouter or OpenAI API keys. These assets are for internal STEER prototype use.

All outputs were visually inspected before being copied into the project. The original built-in outputs remain under `C:\Users\USER\.codex\generated_images\`; the project copies below are the selected deliverables.

## Asset inventory

Each subject has one light and one dark version.

| Subject | Light file | Dark file |
|---|---|---|
| Sack of rice | `light/product-rice.png` | `dark/product-rice.png` |
| Evaporated milk tins | `light/product-evaporated-milk.png` | `dark/product-evaporated-milk.png` |
| Instant-noodle carton | `light/product-instant-noodles.png` | `dark/product-instant-noodles.png` |
| Soft-drink bottles | `light/product-soft-drinks.png` | `dark/product-soft-drinks.png` |
| Cooking-oil bottle | `light/product-cooking-oil.png` | `dark/product-cooking-oil.png` |
| Soap bars | `light/product-soap.png` | `dark/product-soap.png` |
| Sugar bag | `light/product-sugar.png` | `dark/product-sugar.png` |
| Bread | `light/product-bread.png` | `dark/product-bread.png` |
| Shopkeeper woman | `light/person-shopkeeper-woman.png` | `dark/person-shopkeeper-woman.png` |
| Middle-aged man | `light/person-middle-aged-man.png` | `dark/person-middle-aged-man.png` |
| Student with glasses | `light/person-student-glasses.png` | `dark/person-student-glasses.png` |
| Teacher | `light/person-teacher.png` | `dark/person-teacher.png` |
| Textbook and notebook | `light/learning-textbook-notebook.png` | `dark/learning-textbook-notebook.png` |
| Student studying | `light/learning-student-studying.png` | `dark/learning-student-studying.png` |
| Neighborhood shop interior | `light/shop-interior.png` | `dark/shop-interior.png` |

## Light-set prompt template

```text
Use case: product-mockup or photorealistic-natural
Asset type: STEER mobile product, people, learning or shop asset; light set
Primary request: [specific subject from the inventory]
Scene/backdrop: seamless warm-white to very pale grey studio background, or a bright realistic environment for lifestyle/interior assets
Style/medium: premium photorealistic editorial/catalog photography
Composition/framing: centered or purposefully offset; entire subject visible; about 15 percent breathing room; safe for square and 4:3 crops
Lighting/mood: soft natural daylight from upper left; gentle contact shadow; calm, trustworthy and premium
Constraints: unbranded; no readable words, labels, logos, brand marks, watermarks, prices or UI; realistic proportions and materials; authentic Nigerian/West African people and context without stereotypes
```

Subject-specific additions:

- Products specified their exact count, material, arrangement and blank packaging.
- Portraits specified age range, wardrobe, pose, direct/three-quarter gaze, realistic skin texture and safe avatar crop.
- Learning still life required abstract non-readable page marks.
- Student study scene required natural hands and negative space.
- Shop interior required a realistic small provisions shop, unbranded goods, no people and no signage.

## Dark-set edit prompt template

Each dark image used its matching light file as the edit target.

```text
Use case: lighting-weather
Asset type: STEER mobile asset; dark set
Primary request: transform this exact light-set image into the matching dark premium set
Input images: Image 1 is the edit target and exact subject reference
Scene/backdrop: replace the pale background or bright environment with warm charcoal-to-deep-umber tones
Lighting/mood: preserve the soft key direction, lower background exposure, deepen contact shadows and add a subtle controlled amber rim light; premium and calm, not neon
Constraints: preserve identity, subject count, object geometry, pose, expression, materials, camera angle, framing, proportions and blank/unbranded surfaces; no words, labels, logos, brand marks, watermarks, new objects or UI; change only environment/background and lighting
```

## Usage

- Ember and Aurora should prefer `dark/`.
- Sky and Mint should prefer `light/`.
- Do not recolour the people or products in CSS.
- Use `object-fit: cover` with intentional focal positioning; never stretch.
- Images are supporting content, not backgrounds for body text unless a verified solid scrim is present.

